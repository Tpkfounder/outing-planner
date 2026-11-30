// Loads candidates (DB + conditions + drive times) and runs the pure planner.
// Flow A steps 4–9 (spec section 2). The only non-pure part of planning.
import { ACTIVITIES } from "./activities";
import { getLocationConditions, type LocationConditions } from "./conditions";
import { localParts } from "./conditions/normalize";
import { DEFAULT_HOME, DEFAULT_MAX_DRIVE_MINUTES, PREFILTER, isMockMode } from "./config";
import { db, schema } from "./db/client";
import { plan } from "./engine/planner";
import type { Candidate, EngineLocation, PlanResult, Route, TripRequest } from "./engine/types";
import { getDriveTime, roughDriveMinutes, type LatLon } from "./sources/routing";

export type Home = LatLon & { label: string };

export async function getHome(): Promise<Home & { maxDriveMinutes: number; passes: string[] }> {
  const [u] = await db.select().from(schema.users).limit(1);
  if (u) return { label: u.homeLabel, lat: u.homeLat, lon: u.homeLon, maxDriveMinutes: u.maxDriveMinutesDefault, passes: u.passes };
  return { ...DEFAULT_HOME, maxDriveMinutes: DEFAULT_MAX_DRIVE_MINUTES, passes: [] };
}

/** Run `fn` over `items` with at most `n` in flight. */
async function pool<T, U>(items: T[], n: number, fn: (x: T) => Promise<U>): Promise<U[]> {
  const out: U[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

export async function loadCandidates(r: TripRequest, start: LatLon, maxDrive: number): Promise<Candidate[]> {
  const [locs, ski, hikes, rides, food] = await Promise.all([
    db.select().from(schema.locations),
    db.select().from(schema.skiDetails),
    db.select().from(schema.hikeDetails),
    db.select().from(schema.rideDetails),
    db.select().from(schema.foodStops),
  ]);
  const types = new Set(ACTIVITIES.filter((a) => r.activities.includes(a.key)).map((a) => a.type));

  // 1. Straight-line pre-filter, then real routing for the closest N per activity (spec 7).
  const near = locs
    .filter((l) => l.isActive && types.has(l.type))
    .map((l) => ({ l, rough: roughDriveMinutes(start, l) }))
    .filter((x) => x.rough <= maxDrive * PREFILTER.slack)
    .sort((a, b) => a.rough - b.rough);
  const perType = [...types].flatMap((t) => near.filter((x) => x.l.type === t).slice(0, PREFILTER.routeTopN));
  const withDrive = await pool(perType, 4, async (x) => ({ ...x, drive: await getDriveTime(start, x.l) }));
  const inRange = withDrive.filter((x) => x.drive.minutes <= maxDrive);

  // 2. Conditions per location (cached).
  const conds = await pool(inRange, 4, (x) => getLocationConditions(x.l.slug));

  // 3. Build candidates: one per ski area, one per hike/ride route.
  const out: Candidate[] = [];
  inRange.forEach((x, i) => {
    const cond = conds[i] as LocationConditions | null;
    if (!cond) return;
    const s = ski.find((d) => d.locationId === x.l.id);
    const loc: EngineLocation = {
      id: x.l.id,
      slug: x.l.slug,
      name: x.l.name,
      type: x.l.type,
      state: x.l.state,
      region: x.l.region,
      lat: x.l.lat,
      lon: x.l.lon,
      elevationBaseFt: x.l.elevationBaseFt ?? 0,
      elevationSummitFt: x.l.elevationSummitFt,
      tags: x.l.tags,
      isActive: x.l.isActive,
      parkingNotes: x.l.parkingNotes,
      passOrPermitNotes: x.l.passOrPermitNotes,
      officialMapUrl: x.l.officialMapUrl,
      websiteUrl: x.l.websiteUrl,
      ski: s
        ? { verticalFt: s.verticalFt, typicalOpenHour: s.typicalOpenHour ?? 9, typicalCloseHour: s.typicalCloseHour ?? 16, passAffiliations: s.passAffiliations }
        : null,
    };
    const base = {
      location: loc,
      driveMinutes: x.drive.minutes,
      driveMethod: x.drive.method,
      days: cond.days,
      foodStops: food.filter((f) => f.nearLocationIds.includes(x.l.id)).map((f) => ({ name: f.name, kind: f.kind, notes: f.notes, lat: f.lat, lon: f.lon })),
      forecastFetchedAt: cond.sources[0]?.fetchedAt ?? new Date().toISOString(),
    };
    if (x.l.type === "ski_area") out.push({ ...base, activity: "ski", route: null });
    const routes: Route[] =
      x.l.type === "trailhead"
        ? hikes.filter((h) => h.locationId === x.l.id).map((h) => ({ kind: "hike" as const, ...h }))
        : x.l.type === "ride_start"
          ? rides.filter((h) => h.locationId === x.l.id).map((h) => ({ kind: "ride" as const, ...h }))
          : [];
    for (const route of routes) out.push({ ...base, activity: route.kind, route });
  });
  return out;
}

export type PlanRun = PlanResult & {
  start: Home;
  maxDriveMinutes: number;
  mode: "mock" | "live";
  forecastFetchedAt: string | null;
  candidateCount: number;
};

/** Fill defaults from the user's settings, load candidates, and plan. */
export async function runPlan(r: TripRequest): Promise<PlanRun> {
  const home = await getHome();
  const start: Home = r.start?.lat !== undefined && r.start.lon !== undefined ? { label: r.start.label, lat: r.start.lat, lon: r.start.lon } : home;
  const maxDrive = r.maxDriveMinutes ?? home.maxDriveMinutes;
  const request: TripRequest = { ...r, passes: r.passes.length ? r.passes : home.passes };
  const candidates = await loadCandidates(request, start, maxDrive);
  const today = localParts(new Date()).date;
  const result = plan(request, candidates, today);
  const fetched = candidates.map((c) => c.forecastFetchedAt).sort()[0] ?? null;
  return { ...result, start, maxDriveMinutes: maxDrive, mode: isMockMode() ? "mock" : "live", forecastFetchedAt: fetched, candidateCount: candidates.length };
}
