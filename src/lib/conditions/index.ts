// Fetch + normalize conditions for catalog locations. The engine consumes the result.
import { isMockMode } from "../config";
import { highPointFt, locationBySlug, type CatalogLocation } from "../data/catalog";
import { getHourlyForecasts, type WeatherResult } from "../sources/openMeteo";
import { getSunTimes } from "../sources/sun";
import { buildDays, localParts, normalizeHours } from "./normalize";
import type { LocationConditions } from "./types";

export type { LocationConditions } from "./types";

function toConditions(l: CatalogLocation, wx: WeatherResult): LocationConditions {
  const summitFt = highPointFt(l);
  const hours = normalizeHours(wx.data, l.elevationBaseFt, summitFt, null);
  const today = localParts(new Date()).date;
  return {
    slug: l.slug,
    name: l.name,
    lat: l.lat,
    lon: l.lon,
    baseElevationFt: l.elevationBaseFt,
    summitElevationFt: summitFt,
    mode: isMockMode() ? "mock" : "live",
    sources: [{ source: "open-meteo", fetchedAt: wx.fetchedAt, fromCache: wx.fromCache }],
    alerts: [],
    days: buildDays(hours, (date) => getSunTimes(l.lat, l.lon, date), today),
    warnings: [],
  };
}

/** Conditions for many locations at once (batched weather requests). */
export async function getConditionsFor(locs: CatalogLocation[]): Promise<Map<string, LocationConditions>> {
  const wx = await getHourlyForecasts(locs.map((l) => ({ lat: l.lat, lon: l.lon, elevationFt: l.elevationBaseFt })));
  // Locations whose weather couldn't be fetched are left out rather than failing the plan.
  return new Map(locs.flatMap((l, i) => (wx[i] ? [[l.slug, toConditions(l, wx[i])] as const] : [])));
}

export async function getLocationConditions(slug: string): Promise<LocationConditions | null> {
  const l = locationBySlug(slug);
  if (!l) return null;
  return (await getConditionsFor([l])).get(slug) ?? null;
}

/** Raw response for the debug page. */
export async function getRawSources(slug: string) {
  const l = locationBySlug(slug);
  if (!l) return null;
  const [wx] = await getHourlyForecasts([{ lat: l.lat, lon: l.lon, elevationFt: l.elevationBaseFt }]);
  return { openMeteo: wx ?? "unavailable" };
}
