// Town / ZIP lookup for the "Starting from" box. Open-Meteo's free geocoding API: no key, no
// account, CORS allowed (same provider as the weather). Results limited to towns in the
// Northeast and its neighbors so "Burlington" means Vermont.
import { z } from "zod";
import { fetchJson } from "./http";

export type Town = { label: string; lat: number; lon: number; zip: string | null };

const STATES: Record<string, string> = {
  "New York": "NY",
  "New Jersey": "NJ",
  Connecticut: "CT",
  Massachusetts: "MA",
  "Rhode Island": "RI",
  Vermont: "VT",
  "New Hampshire": "NH",
  Maine: "ME",
  Pennsylvania: "PA",
};

const response = z.object({
  results: z
    .array(
      z.object({
        name: z.string(),
        latitude: z.number(),
        longitude: z.number(),
        admin1: z.string().optional(),
        feature_code: z.string().optional(),
        postcodes: z.array(z.string()).optional(),
      }),
    )
    .optional(),
});

const cache = new Map<string, Town[]>();

/** Towns matching a name or ZIP code, Northeast only, best match first. */
export async function searchTowns(query: string): Promise<Town[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const key = q.toLowerCase();
  const hit = cache.get(key);
  if (hit) return hit;

  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  url.search = new URLSearchParams({ name: q, count: "20", language: "en", format: "json", countryCode: "US" }).toString();
  const res = await fetchJson("geocoding", url.toString(), response);
  const zip = /^\d{5}$/.test(q) ? q : null;
  const seen = new Set<string>();
  const towns: Town[] = [];
  for (const r of res.results ?? []) {
    const st = r.admin1 ? STATES[r.admin1] : undefined;
    if (!st || !(r.feature_code ?? "PPL").startsWith("PPL")) continue;
    const label = `${r.name}, ${st}`;
    if (seen.has(label)) continue;
    seen.add(label);
    towns.push({ label: zip ? `${label} ${zip}` : label, lat: +r.latitude.toFixed(4), lon: +r.longitude.toFixed(4), zip: zip ?? r.postcodes?.[0] ?? null });
    if (towns.length >= 6) break;
  }
  cache.set(key, towns);
  return towns;
}
