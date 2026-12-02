// Zod schemas for the JSON files in data/seed/.
// Used by scripts/validate-seed.ts (checks) and src/lib/db/seed.ts (loads into SQLite).
import { z } from "zod";
import { NORTHEAST_BOUNDS, NORTHEAST_STATES } from "../config";

const lat = z.number().min(NORTHEAST_BOUNDS.minLat).max(NORTHEAST_BOUNDS.maxLat);
const lon = z.number().min(NORTHEAST_BOUNDS.minLon).max(NORTHEAST_BOUNDS.maxLon);
const ft = z.number().int().min(0).max(6300); // Mt Washington is 6,288 ft
const url = z.string().url();

/** Fields shared by every location row (section 5, `locations`). */
const baseLocation = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/, "lowercase letters, digits and dashes only"),
  name: z.string().min(2),
  state: z.enum(NORTHEAST_STATES),
  region: z.string().min(2),
  lat,
  lon,
  elevation_base_ft: ft.nullable(),
  elevation_summit_ft: ft.nullable(),
  managing_agency: z.string().nullable(),
  official_map_url: url.nullable(),
  website_url: url.nullable(),
  parking_notes: z.string().nullable(),
  pass_or_permit_notes: z.string().nullable(),
  tags: z.array(z.string()),
  is_active: z.boolean().default(true),
  /** true = coordinates and core stats were cross-checked against a cited source. */
  verified: z.boolean(),
  /** Where the numbers came from (URLs or short notes). */
  sources: z.array(z.string()).min(1),
  /** Fields that still need checking. Free text, e.g. "pass_affiliations". */
  verify: z.array(z.string()).default([]),
});

export const skiAreaSeed = baseLocation.extend({
  ski: z.object({
    vertical_ft: z.number().int().positive().nullable(),
    trail_count: z.number().int().positive().nullable(),
    lift_count: z.number().int().positive().nullable(),
    snowmaking_pct: z.number().int().min(0).max(100).nullable(),
    typical_open_hour: z.number().int().min(6).max(12),
    typical_close_hour: z.number().int().min(14).max(23),
    pass_affiliations: z.array(z.enum(["Epic", "Ikon", "Indy"])),
    terrain_mix: z
      .object({ beginner: z.number(), intermediate: z.number(), advanced: z.number() })
      .nullable(),
  }),
});

/**
 * A seasonal closure (added 2026-12-02). Dates are MM-DD and may wrap the new year.
 * "closed": the route can't be done in that window (hard stop).
 * "extra_miles": a gated road adds this many round-trip miles.
 */
export const closureSeed = z.object({
  from: z.string().regex(/^\d{2}-\d{2}$/),
  to: z.string().regex(/^\d{2}-\d{2}$/),
  what: z.string().min(3),
  effect: z.enum(["closed", "extra_miles"]),
  extra_miles: z.number().positive().optional(),
});

export const hikeRouteSeed = z.object({
  route_name: z.string().min(2),
  distance_mi: z.number().positive().max(30),
  elevation_gain_ft: z.number().int().min(0).max(6000),
  route_type: z.enum(["loop", "out_and_back", "point_to_point"]),
  difficulty: z.enum(["easy", "moderate", "hard", "very_hard"]),
  exposure: z.enum(["sheltered", "partial", "above_treeline"]),
  summit_elevation_ft: ft.nullable(),
  seasonal_notes: z.string().nullable(),
  closures: z.array(closureSeed).default([]),
});

/** A trailhead location with one or more named routes (owner decision 2026-11-26). */
export const trailheadSeed = baseLocation.extend({
  routes: z.array(hikeRouteSeed).min(1),
});

export const rideRouteSeed = z.object({
  route_name: z.string().min(2),
  distance_mi: z.number().positive().max(150),
  elevation_gain_ft: z.number().int().min(0).max(15000),
  route_type: z.enum(["loop", "out_and_back", "point_to_point"]),
  difficulty: z.enum(["easy", "moderate", "hard", "very_hard"]),
  surface: z.enum(["paved", "mostly_paved"]),
  traffic: z.enum(["low", "moderate", "high"]),
  outbound_heading_deg: z.number().int().min(0).max(359),
  max_elevation_ft: ft.nullable(),
  seasonal_notes: z.string().nullable(),
  closures: z.array(closureSeed).default([]),
});

/** A road-ride start with one or more named routes (road cycling, added 2026-11-26). */
export const rideStartSeed = baseLocation.extend({
  routes: z.array(rideRouteSeed).min(1),
});

export const foodStopSeed = z.object({
  name: z.string(),
  lat,
  lon,
  /** Slugs (not ids) so the file stays readable; the seeder resolves them. */
  near_slugs: z.array(z.string()),
  kind: z.enum(["breakfast", "apres", "brewery", "deli"]),
  notes: z.string().nullable(),
  verified: z.boolean(),
});

export const skiAreasFile = z.array(skiAreaSeed);
export const trailheadsFile = z.array(trailheadSeed);
export const rideStartsFile = z.array(rideStartSeed);
export const foodStopsFile = z.array(foodStopSeed);

export type SkiAreaSeed = z.infer<typeof skiAreaSeed>;
export type TrailheadSeed = z.infer<typeof trailheadSeed>;
export type RideStartSeed = z.infer<typeof rideStartSeed>;
export type FoodStopSeed = z.infer<typeof foodStopSeed>;
