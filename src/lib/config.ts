// All tunable constants live here (PROJECT_SPEC.md section 6).
// Milestone 1 only needs the region bounds; weights and thresholds arrive in Milestone 3.

/** Northeast bounding box used by scripts/validate-seed.ts (section 12, Milestone 1). */
export const NORTHEAST_BOUNDS = {
  minLat: 38.8,
  maxLat: 47.5,
  minLon: -80.5,
  maxLon: -66.9,
} as const;

export const NORTHEAST_STATES = ["NY", "NJ", "CT", "MA", "RI", "VT", "NH", "ME", "PA"] as const;

/** Default map view for the Explore page (roughly centered on the region). */
export const MAP_DEFAULT = { lat: 43.2, lon: -73.3, zoom: 7 } as const;

export const DEFAULT_HOME = {
  label: process.env.DEFAULT_HOME_LABEL ?? "Waccabuc, NY",
  lat: Number(process.env.DEFAULT_HOME_LAT ?? 41.2987), // VERIFY: approximate
  lon: Number(process.env.DEFAULT_HOME_LON ?? -73.6012), // VERIFY: approximate
};
