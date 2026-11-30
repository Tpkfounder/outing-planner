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

// ---------------------------------------------------------------------------
// Milestone 2: data sources and conditions (spec section 7)
// ---------------------------------------------------------------------------

/** All displayed times use this zone; everything is stored in UTC (spec section 14). */
export const DISPLAY_TZ = "America/New_York";

/** When true, every adapter returns fixture data and makes no network calls. */
export const isMockMode = () => (process.env.USE_MOCK_DATA ?? "true").toLowerCase() !== "false";

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** How long each source's responses stay in conditions_cache. */
export const CACHE_TTL_MS = {
  nwsPoints: 30 * DAY, // grid lookup barely changes
  nwsHourly: 1 * HOUR,
  nwsAlerts: 30 * MIN,
  openMeteo: 2 * HOUR, // spec: weather cached 1–3 hours
  routing: 30 * DAY, // home → location drive time barely changes
} as const;

/** Network timeout for any single API call. */
export const FETCH_TIMEOUT_MS = 15_000;

/** Days of forecast to fetch, and days of history (for "new snow, last 72h"). */
export const FORECAST_DAYS = 7;
export const PAST_DAYS = 3;

/** Temperature drop per 1,000 ft of elevation gain (spec 6.3). */
export const LAPSE_RATE_F_PER_1000FT = 3.5;

/**
 * Summit wind: Open-Meteo gives 10 m wind at the base and wind at the 850 hPa level
 * (about 4,800 ft). Summit wind is interpolated between the two by elevation, and
 * uses the 850 hPa value at or above that height.
 * VERIFY: tune against Mount Washington Observatory / Whiteface summit observations.
 */
export const SUMMIT_WIND = {
  minSummitFtForUpperAir: 2000,
  /** Summit gust = summit wind × base gust ratio, capped here (upper-air flow is less gusty). */
  maxGustFactor: 1.35,
} as const;

/** "New snow, last 72h" is measured up to this local hour on the trip day. */
export const SNOW_72H_CUTOFF_HOUR = 8;

/** Rough drive estimate before routing (spec section 7): straight-line miles × this many minutes. */
export const ROUGH_DRIVE_MIN_PER_MILE = 1.4;
