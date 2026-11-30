// Open-Meteo adapter: hourly forecast at a given elevation, plus the last few days
// (for "new snow, last 72h"), plus 850 hPa wind for summit estimates.
// VERIFY license: the free API is for non-commercial use (spec section 7). A paid plan
// is needed before the app makes money.
import { z } from "zod";
import { cached, cacheKey, type Cached } from "../cache";
import { CACHE_TTL_MS, FORECAST_DAYS, PAST_DAYS, isMockMode } from "../config";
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

const FT_TO_M = 0.3048;

/** Hourly forecast for a point at `elevationFt`, covering PAST_DAYS back and FORECAST_DAYS ahead. */
export async function getHourlyForecast(lat: number, lon: number, elevationFt: number): Promise<Cached<OpenMeteoResponse>> {
  const mock = isMockMode();
  const key = cacheKey(`${SOURCE}${mock ? ":mock" : ""}`, lat, lon, `${Math.round(elevationFt)}ft`);
  return cached(key, SOURCE, CACHE_TTL_MS.openMeteo, () => (mock ? mockResponse(lat, lon, elevationFt) : fetchLive(lat, lon, elevationFt)));
}

async function fetchLive(lat: number, lon: number, elevationFt: number): Promise<OpenMeteoResponse> {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    elevation: (elevationFt * FT_TO_M).toFixed(0),
    hourly: HOURLY_VARS.join(","),
    temperature_unit: "fahrenheit",
    wind_speed_unit: "mph",
    precipitation_unit: "inch",
    timeformat: "unixtime",
    timezone: "GMT",
    forecast_days: String(FORECAST_DAYS),
    past_days: String(PAST_DAYS),
  }).toString();
  return fetchJson(SOURCE, url.toString(), openMeteoResponse);
}

async function mockResponse(lat: number, lon: number, elevationFt: number): Promise<OpenMeteoResponse> {
  const now = new Date();
  const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - PAST_DAYS);
  const h = mockHours(lat, lon, elevationFt, start, (PAST_DAYS + FORECAST_DAYS) * 24);
  return {
    latitude: lat,
    longitude: lon,
    elevation: elevationFt * FT_TO_M,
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
