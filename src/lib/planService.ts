// Loads candidates (catalog + weather + drive estimates) and runs the pure planner.
// Flow A steps 4–9 (spec section 2). Runs in the browser and in Node scripts.
import { ACTIVITIES } from "./activities";
import { getConditionsFor } from "./conditions";
import { localParts } from "./conditions/normalize";
import { CANDIDATES_PER_ACTIVITY, isMockMode } from "./config";
import { LOCATIONS, foodStopsNear } from "./data/catalog";
import { plan } from "./engine/planner";
import type { Candidate, PlanResult, Route, TripRequest } from "./engine/types";
import { getStartPoint } from "./location";
import { getSettings } from "./settings";
import { getDriveTime, type LatLon } from "./sources/routing";

export type Home = LatLon & { label: string };

/** Where plans start (home or current location) plus the user's defaults. */
export function getHome(): Home & { maxDriveMinutes: number; passes: string[] } {
  const s = getSettings();
  const start = getStartPoint();
  return { label: start.label, lat: start.lat, lon: start.lon, maxDriveMinutes: s.maxDriveMinutes, passes: s.passes };
}

export async function loadCandidates(r: TripRequest, start: LatLon, maxDrive: number): Promise<Candidate[]> {
  const types = new Set(ACTIVITIES.filter((a) => r.activities.includes(a.key)).map((a) => a.type));

  // Closest locations per activity within the drive limit (spec 7: limit the expensive part).
  // Places the user named are always included, whatever the drive.
  const named = new Set(r.places);
  const near = LOCATIONS.filter((l) => l.isActive && types.has(l.type) && (named.size === 0 || named.has(l.slug)))
    .map((l) => ({ l, drive: getDriveTime(start, l) }))
    .filter((x) => named.size > 0 || x.drive.minutes <= maxDrive)
    .sort((a, b) => a.drive.minutes - b.drive.minutes);
  const limit = (t: string) => CANDIDATES_PER_ACTIVITY[ACTIVITIES.find((a) => a.type === t)?.key ?? "hike"];
  const picked = [...types].flatMap((t) => near.filter((x) => x.l.type === t).slice(0, limit(t)));

  const conds = await getConditionsFor(picked.map((x) => x.l));

  const out: Candidate[] = [];
  for (const x of picked) {
    const cond = conds.get(x.l.slug);
    if (!cond) continue;
    const base = {
      location: x.l,
      driveMinutes: x.drive.minutes,
      driveMethod: "estimate" as const,
      days: cond.days,
      foodStops: foodStopsNear(x.l.slug),
      forecastFetchedAt: cond.sources[0]?.fetchedAt ?? new Date().toISOString(),
    };
    if (x.l.type === "ski_area") out.push({ ...base, activity: "ski", route: null });
    const routes: Route[] = [...x.l.hikeRoutes, ...x.l.rideRoutes];
    for (const route of routes) out.push({ ...base, activity: route.kind, route });
  }
  return out;
}

export type PlanRun = PlanResult & {
  start: Home;
  maxDriveMinutes: number;
  mode: "mock" | "live";
  forecastFetchedAt: string | null;
  candidateCount: number;
};

/** Fill defaults from settings, load candidates, and plan. */
export async function runPlan(r: TripRequest): Promise<PlanRun> {
  const home = getHome();
  const start: Home = r.start?.lat !== undefined && r.start.lon !== undefined ? { label: r.start.label, lat: r.start.lat, lon: r.start.lon } : home;
  const maxDrive = r.maxDriveMinutes ?? home.maxDriveMinutes;
  const request: TripRequest = { ...r, passes: r.passes.length ? r.passes : home.passes };
  const candidates = await loadCandidates(request, start, maxDrive);
  const today = localParts(new Date()).date;
  const result = plan(request, candidates, today);
  const fetched = candidates.map((c) => c.forecastFetchedAt).sort()[0] ?? null;
  return { ...result, start, maxDriveMinutes: maxDrive, mode: isMockMode() ? "mock" : "live", forecastFetchedAt: fetched, candidateCount: candidates.length };
}
