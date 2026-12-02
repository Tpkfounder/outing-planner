// Open-Meteo adapter: hourly forecast at each location's elevation, the last few days (for
// "new snow, last 72h"), and 850 hPa wind for summits. Works in the browser (CORS allowed,
// no key) and in Node scripts. Many locations go in one request; results are cached 2 hours.
// VERIFY license: the free API is for non-commercial use (spec section 7).
import { z } from "zod";
import { CACHE_TTL_MS, FORECAST_DAYS, OPEN_METEO_BATCH, OPEN_METEO_PARALLEL, PAST_DAYS, isMockMode } from "../config";
import { readCached, writeCached } from "../storage";
import { fetchJson } from "./http";
import { mockHours } from "./mock";

const SOURCE = "open-meteo";

/**
 * Exactly 10 variables: Open-Meteo counts requests with more than 10 as extra calls against
 * the free limits. Feels-like, total precipitation, fog and the 850 hPa height are derived in
 * normalize.ts instead.
 */
const HOURLY_VARS = [
  "temperature_2m",
  "precipitation_probability",
  "rain",
  "snowfall",
  "cloud_cover",
  "weather_code",
  "wind_speed_10m",
  "wind_gusts_10m",
  "wind_direction_10m",
  "wind_speed_850hPa",
] as const;

const series = z.array(z.number().nullable());

export const openMeteoResponse = z.object({
  latitude: z.number(),
  longitude: z.number(),
  elevation: z.number(),
  hourly_units: z.record(z.string(), z.string()),
  hourly: z.object({
    time: z.array(z.number()), // unix seconds, UTC
    temperature_2m: series,
    apparent_temperature: series.optional(),
    precipitation_probability: series,
    precipitation: series.optional(),
    rain: series,
    snowfall: series,
    cloud_cover: series,
    visibility: series.optional(),
    weather_code: series,
    wind_speed_10m: series,
    wind_gusts_10m: series,
    wind_direction_10m: series,
    wind_speed_850hPa: series,
    wind_direction_850hPa: series.optional(),
    geopotential_height_850hPa: series.optional(),
  }),
});
export type OpenMeteoResponse = z.infer<typeof openMeteoResponse>;

export type WeatherPoint = { lat: number; lon: number; elevationFt: number };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export type WeatherResult = { data: OpenMeteoResponse; fetchedAt: string; fromCache: boolean };

/** Thrown when no weather at all could be fetched (e.g. the free per-minute limit was hit). */
export class WeatherUnavailableError extends Error {}

const FT_TO_M = 0.3048;
const key = (p: WeatherPoint, mock: boolean) => `op:wx:${mock ? "mock:" : ""}${p.lat.toFixed(2)},${p.lon.toFixed(2)}:${Math.round(p.elevationFt)}`;

/**
 * Forecasts for many points, in the same order. Cached points are not re-fetched. A batch that
 * fails (after one retry) leaves its points as null, so callers can plan with what they got.
 */
export async function getHourlyForecasts(points: WeatherPoint[]): Promise<(WeatherResult | null)[]> {
  const mock = isMockMode();
  const out: (WeatherResult | null)[] = points.map((p) => {
    const hit = readCached<OpenMeteoResponse>(key(p, mock));
    return hit ? { ...hit, fromCache: true } : null;
  });
  const missing = points.map((p, i) => ({ p, i })).filter((x) => out[x.i] === null);

  const batches: (typeof missing)[] = [];
  for (let s = 0; s < missing.length; s += OPEN_METEO_BATCH) batches.push(missing.slice(s, s + OPEN_METEO_BATCH));

  // A few requests at a time: much faster than one by one, and well inside the free limits.
  let next = 0;
  async function worker() {
    while (next < batches.length) {
      const batch = batches[next++];
      let responses: OpenMeteoResponse[] | null = null;
      for (let attempt = 0; attempt < 2 && !responses; attempt++) {
        try {
          responses = mock ? batch.map((x) => mockResponse(x.p)) : await fetchBatch(batch.map((x) => x.p));
        } catch {
          if (attempt === 0) await sleep(2500);
        }
      }
      if (!responses) continue;
      const got = responses;
      batch.forEach((x, j) => {
        const fetchedAt = writeCached(key(x.p, mock), got[j], CACHE_TTL_MS.openMeteo);
        out[x.i] = { data: got[j], fetchedAt, fromCache: false };
      });
    }
  }
  await Promise.all(Array.from({ length: Math.min(OPEN_METEO_PARALLEL, batches.length) }, worker));
  if (points.length > 0 && out.every((x) => x === null)) {
    throw new WeatherUnavailableError("The weather service is busy. Try again in a minute.");
  }
  return out;
}

export async function getHourlyForecast(lat: number, lon: number, elevationFt: number): Promise<WeatherResult> {
  const [r] = await getHourlyForecasts([{ lat, lon, elevationFt }]);
  if (!r) throw new WeatherUnavailableError("The weather service is busy. Try again in a minute.");
  return r;
}

async function fetchBatch(points: WeatherPoint[]): Promise<OpenMeteoResponse[]> {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: points.map((p) => p.lat.toFixed(4)).join(","),
    longitude: points.map((p) => p.lon.toFixed(4)).join(","),
    elevation: points.map((p) => (p.elevationFt * FT_TO_M).toFixed(0)).join(","),
    hourly: HOURLY_VARS.join(","),
    temperature_unit: "fahrenheit",
    wind_speed_unit: "mph",
    precipitation_unit: "inch",
    timeformat: "unixtime",
    timezone: "GMT",
    forecast_days: String(FORECAST_DAYS),
    past_days: String(PAST_DAYS),
  }).toString();
  // One location → an object; several → an array, in request order.
  const res = await fetchJson(SOURCE, url.toString(), z.union([z.array(openMeteoResponse), openMeteoResponse]));
  return Array.isArray(res) ? res : [res];
}

function mockResponse(p: WeatherPoint): OpenMeteoResponse {
  const now = new Date();
  const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - PAST_DAYS);
  const h = mockHours(p.lat, p.lon, p.elevationFt, start, (PAST_DAYS + FORECAST_DAYS) * 24);
  return {
    latitude: p.lat,
    longitude: p.lon,
    elevation: p.elevationFt * FT_TO_M,
    hourly_units: { temperature_2m: "°F", snowfall: "inch", precipitation: "inch", visibility: "m", wind_speed_10m: "mp/h" },
    hourly: {
      time: h.map((x) => x.timeSec),
      temperature_2m: h.map((x) => x.tempF),
      apparent_temperature: h.map((x) => x.feelsF),
      precipitation_probability: h.map((x) => x.precipProb),
      precipitation: h.map((x) => x.precipIn),
      rain: h.map((x) => x.rainIn),
      snowfall: h.map((x) => x.snowIn),
      cloud_cover: h.map((x) => x.cloudPct),
      visibility: h.map((x) => x.visibilityM),
      weather_code: h.map((x) => x.weatherCode),
      wind_speed_10m: h.map((x) => x.windMph),
      wind_gusts_10m: h.map((x) => x.gustMph),
      wind_direction_10m: h.map((x) => x.windDir),
      wind_speed_850hPa: h.map((x) => x.wind850Mph),
      wind_direction_850hPa: h.map((x) => x.dir850),
      geopotential_height_850hPa: h.map((x) => x.height850M),
    },
  };
}
