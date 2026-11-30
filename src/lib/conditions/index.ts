// Fetch + normalize conditions for one location. This is the only place that calls the
// weather adapters; the engine (Milestone 3) consumes the LocationConditions it returns.
import { eq } from "drizzle-orm";
import { db, schema } from "../db/client";
import { isMockMode } from "../config";
import * as openMeteo from "../sources/openMeteo";
import * as nws from "../sources/nws";
import { getSunTimes } from "../sources/sun";
import { buildDays, localParts, normalizeHours } from "./normalize";
import type { LocationConditions } from "./types";

export type { LocationConditions } from "./types";

/** Highest point for summit-adjusted values: summit, else the highest hike/ride route point. */
async function summitFtFor(locationId: number, type: string, base: number, summit: number | null): Promise<number> {
  if (summit !== null) return summit;
  if (type === "ride_start") {
    const rides = await db.select({ m: schema.rideDetails.maxElevationFt }).from(schema.rideDetails).where(eq(schema.rideDetails.locationId, locationId));
    return Math.max(base, ...rides.map((r) => r.m ?? base));
  }
  const hikes = await db.select({ m: schema.hikeDetails.summitElevationFt }).from(schema.hikeDetails).where(eq(schema.hikeDetails.locationId, locationId));
  return Math.max(base, ...hikes.map((r) => r.m ?? base));
}

export async function getLocationConditions(slug: string): Promise<LocationConditions | null> {
  const [loc] = await db.select().from(schema.locations).where(eq(schema.locations.slug, slug)).limit(1);
  if (!loc) return null;

  const warnings: string[] = [];
  const baseFt = loc.elevationBaseFt ?? 0;
  if (loc.elevationBaseFt === null) warnings.push("No base elevation in seed data; using 0 ft.");
  const summitFt = await summitFtFor(loc.id, loc.type, baseFt, loc.elevationSummitFt);

  const om = await openMeteo.getHourlyForecast(loc.lat, loc.lon, baseFt);
  const sources = [{ source: "open-meteo", fetchedAt: om.fetchedAt, fromCache: om.fromCache }];

  // NWS is a cross-check and the alert source; if it fails, keep going with a warning.
  let nwsHourly: nws.NwsHourly | null = null;
  let alerts: LocationConditions["alerts"] = [];
  try {
    const h = await nws.getHourlyForecast(loc.lat, loc.lon);
    nwsHourly = h.data;
    sources.push({ source: "nws-hourly", fetchedAt: h.fetchedAt, fromCache: h.fromCache });
    const a = await nws.getAlerts(loc.lat, loc.lon);
    alerts = a.data.features.map((f) => ({
      event: f.properties.event,
      headline: f.properties.headline ?? null,
      severity: f.properties.severity ?? null,
      ends: f.properties.ends ?? f.properties.expires ?? null,
    }));
    sources.push({ source: "nws-alerts", fetchedAt: a.fetchedAt, fromCache: a.fromCache });
  } catch (err) {
    warnings.push(`NWS unavailable: ${err instanceof Error ? err.message : String(err)}`);
  }

  const hours = normalizeHours(om.data, baseFt, summitFt, nwsHourly);
  const today = localParts(new Date()).date;
  const days = buildDays(hours, (date) => getSunTimes(loc.lat, loc.lon, date), today);

  return {
    slug: loc.slug,
    name: loc.name,
    lat: loc.lat,
    lon: loc.lon,
    baseElevationFt: baseFt,
    summitElevationFt: summitFt,
    mode: isMockMode() ? "mock" : "live",
    sources,
    alerts,
    days,
    warnings,
  };
}

/** Raw responses for the debug page. */
export async function getRawSources(slug: string) {
  const [loc] = await db.select().from(schema.locations).where(eq(schema.locations.slug, slug)).limit(1);
  if (!loc) return null;
  const om = await openMeteo.getHourlyForecast(loc.lat, loc.lon, loc.elevationBaseFt ?? 0);
  const nwsHourly = await nws.getHourlyForecast(loc.lat, loc.lon).catch((e: unknown) => ({ error: String(e) }));
  const alerts = await nws.getAlerts(loc.lat, loc.lon).catch((e: unknown) => ({ error: String(e) }));
  return { openMeteo: om, nwsHourly, nwsAlerts: alerts };
}
