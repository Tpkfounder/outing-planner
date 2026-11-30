// Drive time from home to a location. OpenRouteService in live mode (needs ORS_API_KEY);
// a straight-line estimate in mock mode or when no key is set. Cached ~30 days because
// home → location drive time barely changes (spec section 7). Live traffic comes later.
import { z } from "zod";
import { cached, cacheKey } from "../cache";
import { CACHE_TTL_MS, ROUGH_DRIVE_MIN_PER_MILE, isMockMode } from "../config";
import { fetchJson } from "./http";
import { milesBetween } from "./mock";

const SOURCE = "routing";

export type LatLon = { lat: number; lon: number };
export type DriveTime = {
  minutes: number;
  miles: number;
  /** "ors" = real road routing; "estimate" = straight line × ROUGH_DRIVE_MIN_PER_MILE. */
  method: "ors" | "estimate";
  fetchedAt: string;
};

const orsResponse = z.object({
  routes: z.array(z.object({ summary: z.object({ distance: z.number(), duration: z.number() }) })).min(1),
});

/** Quick straight-line estimate, used to pre-filter candidates before real routing. */
export function roughDriveMinutes(from: LatLon, to: LatLon): number {
  return Math.round(milesBetween(from, to) * ROUGH_DRIVE_MIN_PER_MILE);
}

export async function getDriveTime(from: LatLon, to: LatLon): Promise<DriveTime> {
  const key = process.env.ORS_API_KEY;
  if (isMockMode() || !key) {
    const miles = milesBetween(from, to);
    return { minutes: roughDriveMinutes(from, to), miles: Math.round(miles * 1.25), method: "estimate", fetchedAt: new Date().toISOString() };
  }
  const ck = cacheKey(SOURCE, from.lat, from.lon, `${to.lat.toFixed(3)},${to.lon.toFixed(3)}`);
  const res = await cached(ck, SOURCE, CACHE_TTL_MS.routing, async () => {
    const data = await fetchJson(SOURCE, "https://api.openrouteservice.org/v2/directions/driving-car", orsResponse, {
      method: "POST",
      headers: { Authorization: key, "Content-Type": "application/json" },
      body: JSON.stringify({ coordinates: [[from.lon, from.lat], [to.lon, to.lat]] }),
    });
    const s = data.routes[0].summary;
    return { minutes: Math.round(s.duration / 60), miles: Math.round(s.distance / 1609.34) };
  });
  return { ...res.data, method: "ors", fetchedAt: res.fetchedAt };
}
