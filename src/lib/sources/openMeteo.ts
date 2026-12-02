// Open-Meteo adapter: hourly forecast at each location's elevation, the last few days (for
// "new snow, last 72h"), and 850 hPa wind for summits. Works in the browser (CORS allowed,
// no key) and in Node scripts. Many locations go in one request; results are cached 2 hours.
// VERIFY license: the free API is for non-commercial use (spec section 7).
import { z } from "zod";
import { CACHE_TTL_MS, FORECAST_DAYS, OPEN_METEO_BATCH, PAST_DAYS, isMockMode } from "../config";
import { readCached, writeCached } from "../storage";
import { fetchJson } from "./http";
import { mockHours } from "./mock";

const SOURCE = "open-meteo";

const HOURLY_VARS = [
  "temperature_2m",
  "apparent_temperature",
  "precipitation_probability",
  "precipitation",
  "rain",
  "snowfall",
  "cloud_cover",
  "visibility",
  "weather_code",
  "wind_speed_10m",
  "wind_gusts_10m",
  "wind_direction_10m",
  "wind_speed_850hPa",
  "wind_direction_850hPa",
  "geopotential_height_850hPa",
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
    apparent_temperature: series,
    precipitation_probability: series,
    precipitation: series,
    rain: series,
    snowfall: series,
    cloud_cover: series,
    visibility: series,
    weather_code: series,
    wind_speed_10m: series,
    wind_gusts_10m: series,
    wind_direction_10m: series,
    wind_speed_850hPa: series,
    wind_direction_850hPa: series,
    geopotential_height_850hPa: series,
  }),
});
export type OpenMeteoResponse = z.infer<typeof openMeteoResponse>;

export type WeatherPoint = { lat: number; lon: number; elevationFt: number };
export type WeatherResult = { data: OpenMeteoResponse; fetchedAt: string; fromCache: boolean };

const FT_TO_M = 0.3048;
const key = (p: WeatherPoint, mock: boolean) => `op:wx:${mock ? "mock:" : ""}${p.lat.toFixed(2)},${p.lon.toFixed(2)}:${Math.round(p.elevationFt)}`;

/** Forecasts for many points, in the same order. Cached points are not re-fetched. */
export async function getHourlyForecasts(points: WeatherPoint[]): Promise<WeatherResult[]> {
  const mock = isMockMode();
  const out: (WeatherResult | null)[] = points.map((p) => {
    const hit = readCached<OpenMeteoResponse>(key(p, mock));
    return hit ? { ...hit, fromCache: true } : null;
  });
  const missing = points.map((p, i) => ({ p, i })).filter((x) => out[x.i] === null);

  for (let s = 0; s < missing.length; s += OPEN_METEO_BATCH) {
    const batch = missing.slice(s, s + OPEN_METEO_BATCH);
    const responses = mock ? batch.map((x) => mockResponse(x.p)) : await fetchBatch(batch.map((x) => x.p));
    batch.forEach((x, j) => {
      const fetchedAt = writeCached(key(x.p, mock), responses[j], CACHE_TTL_MS.openMeteo);
      out[x.i] = { data: responses[j], fetchedAt, fromCache: false };
    });
  }
  return out as WeatherResult[];
}

export async function getHourlyForecast(lat: number, lon: number, elevationFt: number): Promise<WeatherResult> {
  return (await getHourlyForecasts([{ lat, lon, elevationFt }]))[0];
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
