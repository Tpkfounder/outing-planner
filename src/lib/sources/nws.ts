// National Weather Service adapter (api.weather.gov): point lookup, hourly forecast, alerts.
// Free; requires a User-Agent with contact info (NWS_USER_AGENT in .env).
// Two-step: /points/{lat},{lon} → forecastHourly URL. The point lookup is cached ~30 days.
import { z } from "zod";
import { cached, cacheKey, type Cached } from "../cache";
import { CACHE_TTL_MS, PAST_DAYS, FORECAST_DAYS, isMockMode } from "../config";
import { fetchJson, SourceError } from "./http";
import { degToCompass, mockHours } from "./mock";

const SOURCE = "nws";
const BASE = "https://api.weather.gov";

const pointsResponse = z.object({
  properties: z.object({
    gridId: z.string(),
    gridX: z.number(),
    gridY: z.number(),
    forecastHourly: z.string(),
    forecastZone: z.string().optional(),
  }),
});

const hourlyResponse = z.object({
  properties: z.object({
    updateTime: z.string().optional(),
    periods: z.array(
      z.object({
        startTime: z.string(),
        endTime: z.string(),
        temperature: z.number(),
        temperatureUnit: z.string(),
        windSpeed: z.string(), // "10 mph" or "5 to 10 mph"
        windDirection: z.string(),
        probabilityOfPrecipitation: z.object({ value: z.number().nullable() }).optional(),
        shortForecast: z.string(),
      }),
    ),
  }),
});

const alertsResponse = z.object({
  features: z.array(
    z.object({
      properties: z.object({
        event: z.string(),
        headline: z.string().nullable().optional(),
        severity: z.string().optional(),
        onset: z.string().nullable().optional(),
        ends: z.string().nullable().optional(),
        expires: z.string().nullable().optional(),
      }),
    }),
  ),
});

export type NwsHourly = z.infer<typeof hourlyResponse>;
export type NwsAlerts = z.infer<typeof alertsResponse>;
type NwsPoint = z.infer<typeof pointsResponse>;

function headers(): HeadersInit {
  const ua = process.env.NWS_USER_AGENT;
  if (!ua || ua.includes("your-email@example.com")) {
    throw new SourceError(SOURCE, "set NWS_USER_AGENT in .env to an app name plus your contact email (NWS requires it)");
  }
  return { "User-Agent": ua, Accept: "application/geo+json" };
}

/** NWS rejects more than 4 decimals in /points. */
const pt = (x: number) => x.toFixed(4);

async function getPoint(lat: number, lon: number): Promise<NwsPoint> {
  const key = cacheKey(`${SOURCE}:points`, lat, lon);
  const res = await cached(key, SOURCE, CACHE_TTL_MS.nwsPoints, () =>
    fetchJson(SOURCE, `${BASE}/points/${pt(lat)},${pt(lon)}`, pointsResponse, { headers: headers() }),
  );
  return res.data;
}

/** Hourly forecast periods (about 7 days ahead). */
export async function getHourlyForecast(lat: number, lon: number): Promise<Cached<NwsHourly>> {
  if (isMockMode()) {
    return cached(cacheKey(`${SOURCE}:hourly:mock`, lat, lon), SOURCE, CACHE_TTL_MS.nwsHourly, async () => mockHourly(lat, lon));
  }
  const point = await getPoint(lat, lon);
  return cached(cacheKey(`${SOURCE}:hourly`, lat, lon), SOURCE, CACHE_TTL_MS.nwsHourly, () =>
    fetchJson(SOURCE, point.properties.forecastHourly, hourlyResponse, { headers: headers() }),
  );
}

/** Active watches, warnings and advisories for the point. */
export async function getAlerts(lat: number, lon: number): Promise<Cached<NwsAlerts>> {
  if (isMockMode()) {
    return cached(cacheKey(`${SOURCE}:alerts:mock`, lat, lon), SOURCE, CACHE_TTL_MS.nwsAlerts, async () => ({ features: [] }));
  }
  return cached(cacheKey(`${SOURCE}:alerts`, lat, lon), SOURCE, CACHE_TTL_MS.nwsAlerts, () =>
    fetchJson(SOURCE, `${BASE}/alerts/active?point=${pt(lat)},${pt(lon)}`, alertsResponse, { headers: headers() }),
  );
}

/** Parse "10 mph" or "5 to 10 mph" → the higher number. */
export function parseNwsWindMph(s: string): number | null {
  const nums = s.match(/\d+/g);
  return nums ? Math.max(...nums.map(Number)) : null;
}

function mockHourly(lat: number, lon: number): NwsHourly {
  const now = new Date();
  const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), now.getUTCHours());
  const hours = mockHours(lat, lon, 0, start, FORECAST_DAYS * 24 - PAST_DAYS); // NWS covers ~156 h
  return {
    properties: {
      updateTime: now.toISOString(),
      periods: hours.map((h) => ({
        startTime: new Date(h.timeSec * 1000).toISOString(),
        endTime: new Date(h.timeSec * 1000 + 3600_000).toISOString(),
        temperature: Math.round(h.tempF),
        temperatureUnit: "F",
        windSpeed: `${Math.round(h.windMph)} mph`,
        windDirection: degToCompass(h.windDir),
        probabilityOfPrecipitation: { value: h.precipProb },
        shortForecast: h.precipIn > 0 ? (h.snowIn > 0 ? "Snow" : "Rain") : h.cloudPct > 60 ? "Mostly Cloudy" : "Mostly Sunny",
      })),
    },
  };
}
