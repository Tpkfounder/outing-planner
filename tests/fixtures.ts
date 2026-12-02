// Hand-built fixtures for engine tests. No network, no database.
import type { DayConditions, HourConditions } from "../src/lib/conditions/types";
import { localTime } from "../src/lib/engine/score/common";
import type { Candidate, EngineLocation, HikeRoute, RideRoute, TripRequest } from "../src/lib/engine/types";

export type HourOverrides = Partial<Omit<HourConditions, "time" | "localHour">>;

const BASE_HOUR: Omit<HourConditions, "time" | "localHour"> = {
  tempF: 28,
  feelsLikeF: 24,
  windMph: 8,
  gustMph: 14,
  windDirDeg: 300,
  precipProbPct: 5,
  precipIn: 0,
  rainIn: 0,
  snowIn: 0,
  cloudPct: 20,
  visibilityMi: 15,
  weatherCode: 1,
  summitTempF: 20,
  summitWindMph: 12,
  summitGustMph: 18,
  summitWindChillF: 8,
  nwsTempF: null,
};

/**
 * A 24-hour local day. `hour` can override any field per local hour (0–23).
 * The summary is computed from the hours; `summary` overrides win.
 */
export function makeDay(
  date: string,
  opts: {
    all?: HourOverrides;
    hour?: (h: number) => HourOverrides;
    summary?: Partial<DayConditions["summary"]>;
    sunrise?: string;
    sunset?: string;
  } = {},
): DayConditions {
  const start = localTime(date, "00:00");
  const hours: HourConditions[] = Array.from({ length: 24 }, (_, i) => ({
    ...BASE_HOUR,
    ...opts.all,
    ...(opts.hour?.(i) ?? {}),
    time: new Date(start.getTime() + i * 3600_000).toISOString(),
    localHour: i,
  }));
  const f = (k: keyof HourConditions) => hours.map((h) => h[k] as number);
  const sum = (k: keyof HourConditions) => f(k).reduce((a, x) => a + x, 0);
  return {
    date,
    sunrise: localTime(date, opts.sunrise ?? "07:00").toISOString(),
    sunset: localTime(date, opts.sunset ?? "16:30").toISOString(),
    hours,
    summary: {
      minTempF: Math.min(...f("tempF")),
      maxTempF: Math.max(...f("tempF")),
      maxWindMph: Math.max(...f("windMph")),
      maxGustMph: Math.max(...f("gustMph")),
      maxPrecipProbPct: Math.max(...f("precipProbPct")),
      totalPrecipIn: sum("precipIn"),
      totalRainIn: sum("rainIn"),
      totalSnowIn: sum("snowIn"),
      avgCloudPct: Math.round(sum("cloudPct") / 24),
      summitMinTempF: Math.min(...f("summitTempF")),
      summitMaxGustMph: Math.max(...f("summitGustMph")),
      summitMinWindChillF: Math.min(...f("summitWindChillF")),
      snowLast72hIn: 0,
      hoursSinceRain: null,
      ...opts.summary,
    },
  };
}

export function makeLocation(over: Partial<EngineLocation> = {}): EngineLocation {
  return {
    id: 1,
    slug: "test",
    name: "Test Location",
    type: "ski_area",
    state: "NY",
    region: "Catskills",
    lat: 42.2,
    lon: -74.2,
    elevationBaseFt: 1500,
    elevationSummitFt: 3100,
    tags: [],
    isActive: true,
    parkingNotes: null,
    passOrPermitNotes: null,
    officialMapUrl: null,
    websiteUrl: null,
    ski: { verticalFt: 1600, typicalOpenHour: 9, typicalCloseHour: 16, passAffiliations: ["Epic"] },
    ...over,
  };
}

export const hikeRoute = (over: Partial<HikeRoute> = {}): HikeRoute => ({
  kind: "hike",
  id: 1,
  routeName: "Test Trail",
  distanceMi: 5,
  elevationGainFt: 2000,
  routeType: "out_and_back",
  difficulty: "moderate",
  exposure: "sheltered",
  summitElevationFt: 3500,
  seasonalNotes: null,
  closures: [],
  ...over,
});

export const rideRoute = (over: Partial<RideRoute> = {}): RideRoute => ({
  kind: "ride",
  id: 1,
  routeName: "Test Loop",
  distanceMi: 28,
  elevationGainFt: 1500,
  routeType: "loop",
  difficulty: "moderate",
  surface: "paved",
  traffic: "low",
  outboundHeadingDeg: 0,
  maxElevationFt: 700,
  seasonalNotes: null,
  closures: [],
  ...over,
});

export function makeCandidate(over: Partial<Candidate> & Pick<Candidate, "activity" | "days">): Candidate {
  const type = over.activity === "ski" ? "ski_area" : over.activity === "hike" ? "trailhead" : "ride_start";
  return {
    location: makeLocation({ type, ski: over.activity === "ski" ? makeLocation().ski : null }),
    route: over.activity === "hike" ? hikeRoute() : over.activity === "ride" ? rideRoute() : null,
    driveMinutes: 90,
    driveMethod: "estimate",
    foodStops: [],
    forecastFetchedAt: "2026-12-01T11:04:00.000Z",
    ...over,
  };
}

export function makeRequest(over: Partial<TripRequest> = {}): TripRequest {
  return {
    activities: ["ski", "hike", "ride"],
    date: "2026-12-09",
    dateFlex: "exact",
    start: null,
    maxDriveMinutes: 150,
    mustBeBackBy: null,
    earliestDeparture: null,
    difficulty: "any",
    groupNotes: [],
    passes: [],
    preferences: [],
    missingFields: [],
    places: [],
    ...over,
  };
}

/** 2026-12-09 is a Wednesday (quiet); 2026-12-12 is a Saturday. */
export const WEDNESDAY = "2026-12-09";
export const SATURDAY = "2026-12-12";
