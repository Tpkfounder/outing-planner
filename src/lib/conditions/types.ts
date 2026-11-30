// The normalized Conditions object (spec section 12, Milestone 2).
// The scoring engine (Milestone 3) reads only these types, never raw API data.

export type HourConditions = {
  /** Start of the hour, ISO UTC. */
  time: string;
  /** Local hour 0–23 in America/New_York, for display and time windows. */
  localHour: number;

  // At the location's base / trailhead / ride start elevation
  tempF: number;
  feelsLikeF: number;
  windMph: number;
  gustMph: number;
  windDirDeg: number;
  precipProbPct: number;
  precipIn: number;
  rainIn: number;
  snowIn: number;
  cloudPct: number;
  visibilityMi: number | null;
  /** WMO weather code from Open-Meteo. */
  weatherCode: number;

  // Summit / high point (lapse-rate temperature; upper-air-blended wind)
  summitTempF: number;
  summitWindMph: number;
  summitGustMph: number;
  summitWindChillF: number;

  /** NWS hourly temperature for the same hour, as a cross-check (null when NWS has no data). */
  nwsTempF: number | null;
};

export type DaySummary = {
  minTempF: number;
  maxTempF: number;
  maxWindMph: number;
  maxGustMph: number;
  maxPrecipProbPct: number;
  totalPrecipIn: number;
  totalRainIn: number;
  totalSnowIn: number;
  avgCloudPct: number;
  summitMinTempF: number;
  summitMaxGustMph: number;
  summitMinWindChillF: number;
  /** Snowfall in the 72 h ending SNOW_72H_CUTOFF_HOUR local on this day. */
  snowLast72hIn: number;
  /** Hours since the last hour with rain (any amount), counted to the start of this day; null if none in range. */
  hoursSinceRain: number | null;
};

export type DayConditions = {
  /** Local calendar date, YYYY-MM-DD (America/New_York). */
  date: string;
  sunrise: string;
  sunset: string;
  hours: HourConditions[];
  summary: DaySummary;
};

export type LocationConditions = {
  slug: string;
  name: string;
  lat: number;
  lon: number;
  baseElevationFt: number;
  summitElevationFt: number;
  mode: "mock" | "live";
  /** When each source's data was fetched (ISO UTC). Shown as "Forecast updated …" on plans. */
  sources: { source: string; fetchedAt: string; fromCache: boolean }[];
  alerts: { event: string; headline: string | null; severity: string | null; ends: string | null }[];
  days: DayConditions[];
  warnings: string[];
};
