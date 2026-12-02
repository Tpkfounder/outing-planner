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

/**
 * When true, weather is generated test data and nothing is fetched.
 * Browser: the Settings toggle (localStorage "op:mock" = "1"). Scripts/tests: USE_MOCK_DATA=true.
 */
export const isMockMode = (): boolean => {
  // Only a real browser counts (Node 26 has its own localStorage global).
  if (typeof window !== "undefined" && window.localStorage) return window.localStorage.getItem("op:mock") === "1";
  return (process.env.USE_MOCK_DATA ?? "false").toLowerCase() === "true";
};

/** URL prefix when hosted under a sub-path (GitHub Pages: "/outing-planner"). Empty locally. */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** How long fetched weather stays in the browser cache (spec: 1–3 hours). */
export const CACHE_TTL_MS = { openMeteo: 2 * HOUR } as const;
void DAY;

/** Locations per Open-Meteo request (it accepts comma-separated coordinates), and how many requests run at once. */
export const OPEN_METEO_BATCH = 40;
export const OPEN_METEO_PARALLEL = 3;

/** Saved plans older than this are re-scored when the app opens (spec 3a replaces the cron). */
export const RESCORE_AFTER_HOURS = 3;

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

/**
 * Drive-time estimate (spec 3a: no routing API). Road miles = straight-line × roadFactor; the
 * first `localMiles` at `localMph` (back roads, towns), the rest at `highwayMph`, plus overhead.
 * Checked against typical drive times from Waccabuc: Hunter ≈ 2 h, Slide ≈ 2 h,
 * Mount Washington ≈ 5¼ h, Ward Pound Ridge ≈ 15 min. VERIFY more routes.
 */
export const DRIVE_ESTIMATE = { overheadMin: 10, roadFactor: 1.2, localMiles: 40, localMph: 40, highwayMph: 62 } as const;

/** Leaving before this local time gets a "consider going the night before" warning. */
export const EARLY_DEPARTURE_WARNING = "05:00";

// ---------------------------------------------------------------------------
// Milestone 3: engine weights and thresholds (spec section 6). Tune here.
// Piecewise curves are [input, points] pairs; values between points are interpolated.
// ---------------------------------------------------------------------------

export type Curve = readonly (readonly [number, number])[];

/** Score labels (spec 6.1). A hard stop caps the score at NO_GO_MAX. */
export const LABELS = { GREAT: 80, GOOD: 65, MARGINAL: 50, POOR: 26 } as const;
export const NO_GO_MAX = 25;

/** Drive penalty: points off per DRIVE_PENALTY.per minutes beyond DRIVE_PENALTY.freeMinutes. */
export const DRIVE_PENALTY = { freeMinutes: 60, per: 30, points: 1 } as const;
export const DEFAULT_MAX_DRIVE_MINUTES = 150;
/** Extra margin on the straight-line pre-filter before real routing (spec 7: route only the top ~15). */
export const PREFILTER = { slack: 1.2, routeTopN: 15 } as const;

/**
 * How many locations per activity a search scores (closest first, within the drive limit).
 * Each one is a weather download (~19 KB cached on the phone), so keep the total under ~200.
 */
export const CANDIDATES_PER_ACTIVITY = { ski: 30, hike: 100, ride: 30 } as const;

export const DRIVE_BUFFER_MIN = 15; // spec 6.4

export const SKI = {
  weights: { newSnow72h: 25, snowDuringDay: 10, baseQuality: 15, temperature: 15, wind: 15, rain: 15, crowds: 5, openTerrain: 0, mountainSize: 10 },
  /** Added 2026-11-30 (not in the original spec table): vertical ft → points. Set the weight to 0 to disable. */
  mountainSizeCurve: [[300, 30], [1000, 60], [2000, 90], [3000, 100]] as Curve,
  /** Default plan ends by this hour even where night skiing runs later. */
  dayCloseHour: 16,
  newSnowCurve: [[0, 30], [3, 60], [6, 85], [10, 100]] as Curve,
  snowDuringDayCurve: [[0, 50], [0.5, 85], [2, 100], [6, 100], [12, 70]] as Curve,
  /** Hours since the last rain → surface points (recent rain = icy). */
  baseQualityCurve: [[0, 20], [24, 30], [48, 45], [96, 70], [168, 85]] as Curve,
  /** Fresh snow (in, last 72 h) that resurfaces the base. */
  resurfaceSnowIn: 3,
  temperatureCurve: [[-10, 20], [5, 50], [18, 100], [32, 100], [40, 65], [50, 35]] as Curve,
  windChillHard: -10,
  windChillSoft: 5,
  gustCurve: [[20, 100], [35, 75], [50, 30], [65, 5]] as Curve,
  /** Sustained summit wind (mph) that is a hard stop (spec 6.2). */
  hardStopSustainedWind: 50,
  /** "Any rain on the day = big penalty" (spec 6.2): base points + per inch, capped. */
  rainPenalty: { base: 10, perIn: 40, max: 30 },
  crowd: { saturdayOrHoliday: 40, sunday: 60, weekday: 95, smallHillVerticalFt: 1200, smallHillExtra: 15 },
  startAfterOpenMin: 30,
  endBeforeCloseMin: 30,
  minSkiHours: 2,
  /** Rough season, MM-DD. VERIFY: varies by resort and snow year. */
  season: { opens: "11-15", closes: "04-20" },
} as const;

export const HIKE = {
  weights: { precipitation: 25, summitWind: 15, temperature: 15, sky: 15, daylight: 15, surface: 10, crowds: 5 },
  aboveTreelineWindMultiplier: 2,
  viewsSkyMultiplier: 1.5,
  precipProbCurve: [[0, 100], [20, 90], [40, 65], [60, 40], [80, 20], [100, 10]] as Curve,
  precipAmountPenaltyPerIn: 60,
  summitGustCurve: [[0, 100], [20, 90], [30, 70], [40, 45], [50, 25], [60, 10]] as Curve,
  windChillCurve: [[-20, 0], [-10, 15], [0, 35], [15, 60], [25, 80], [35, 100]] as Curve,
  heatCurve: [[70, 100], [85, 70], [95, 35]] as Curve,
  cloudCurve: [[0, 100], [50, 75], [90, 35], [100, 25]] as Curve,
  daylightBufferCurve: [[0, 20], [30, 55], [60, 80], [120, 100]] as Curve,
  crowd: { weekend: 60, weekday: 95 },
  hardStopWindChillAboveTreeline: -10,
  /** Naismith (spec 6.4). */
  naismith: { mph: 2.5, ftPerHour: 2000 },
  difficultyFactor: { easy: 1.0, moderate: 1.1, hard: 1.2, very_hard: 1.3 },
  kidsFactor: 1.25,
  winterFactor: 1.2,
  descentShare: 0.4,
  safetyBufferMin: 45,
  defaultStart: "08:00",
  /** Mud season (spec 6.3). VERIFY by state. */
  mudSeason: { from: "03-15", to: "05-31", states: ["VT", "NH"], regions: ["Adirondacks"], minElevationFt: 2500 },
} as const;

export const RIDE = {
  weights: { precipitation: 20, temperature: 20, wind: 20, surface: 15, daylight: 10, traffic: 10, sky: 5 },
  temperatureCurve: [[25, 0], [35, 15], [40, 30], [50, 70], [55, 100], [75, 100], [85, 75], [90, 50], [98, 20]] as Curve,
  windCurve: [[0, 100], [8, 90], [15, 65], [20, 45], [25, 25], [30, 10]] as Curve,
  headwindHomeMph: 8,
  headwindHomePenalty: 10,
  tailwindHomeBonus: 5,
  traffic: { low: 95, moderate: 75, high: 50, weekendHigh: 35, foliageExtra: 15 },
  foliage: { from: "09-20", to: "10-20" },
  hardStopSustainedWind: 25,
  /** Wait for roads to reach this temperature before starting, if the day allows. */
  minStartTempF: 35,
  avgSpeedMph: 14,
  climbFtPerHour: 1500,
  stopMinPerHour: 10,
  defaultStart: "09:00",
  latestStart: "13:00",
  /** Ride from home when the start is this close (spec 6.3b). */
  fromHomeMaxDriveMin: 20,
  lightsWithinMinOfSunset: 60,
  /** High summit roads assumed closed outside this window. VERIFY per road. */
  summitRoadSeason: { opens: "05-25", closes: "10-20", minElevationFt: 3000 },
} as const;

/** Backup engine (spec 6.5). */
export const BACKUP = { minScore: 50, differentZoneMiles: 25 } as const;

/** Preference penalties (spec 6.1). */
export const PREFERENCE = {
  difficultyOffByOne: 12,
  difficultyOffByTwo: 22,
  kidsOnVeryHard: 15,
  dogNotAllowed: 30,
  passNotHonored: 5,
  missingWantedFeature: 3,
} as const;

/** US holidays treated like Saturdays for crowds (MM-DD, fixed dates only). VERIFY: add floating holidays. */
export const HOLIDAYS = ["01-01", "07-04", "12-24", "12-25", "12-26", "12-31"] as const;
