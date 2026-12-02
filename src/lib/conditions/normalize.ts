// Pure functions: raw source data in → normalized Conditions out. No API calls here.
import { DISPLAY_TZ, FORECAST_DAYS, LAPSE_RATE_F_PER_1000FT, SNOW_72H_CUTOFF_HOUR, SUMMIT_WIND } from "../config";
import type { OpenMeteoResponse } from "../sources/openMeteo";
import type { SunTimes } from "../sources/sun";
import type { DayConditions, DaySummary, HourConditions } from "./types";

/** Optional second forecast to compare against (the NWS hourly shape). Unused in the static site. */
type NwsHourly = { properties: { periods: { startTime: string; temperature: number; temperatureUnit: string }[] } };

const M_TO_FT = 3.28084;

/** Local date "YYYY-MM-DD" and hour in America/New_York for a UTC instant. */
export function localParts(d: Date): { date: string; hour: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: DISPLAY_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return { date: `${get("year")}-${get("month")}-${get("day")}`, hour: Number(get("hour")) };
}

/** NWS wind chill (°F). Only defined for T ≤ 50°F and wind ≥ 3 mph; otherwise returns T. */
export function windChillF(tempF: number, windMph: number): number {
  if (tempF > 50 || windMph < 3) return tempF;
  const v = windMph ** 0.16;
  return 35.74 + 0.6215 * tempF - 35.75 * v + 0.4275 * tempF * v;
}

/** Temperature at another elevation using the spec's lapse rate. */
export function lapseTempF(tempF: number, fromFt: number, toFt: number): number {
  return tempF - ((toFt - fromFt) / 1000) * LAPSE_RATE_F_PER_1000FT;
}

/**
 * Summit wind estimate: interpolate between 10 m wind at the base and 850 hPa wind,
 * by elevation. Low summits (below SUMMIT_WIND.minSummitFtForUpperAir) use base wind.
 */
export function summitWindMph(baseWind: number, baseFt: number, summitFt: number, wind850: number | null, height850Ft: number | null): number {
  if (wind850 === null || height850Ft === null || summitFt < SUMMIT_WIND.minSummitFtForUpperAir) return baseWind;
  if (summitFt >= height850Ft) return wind850;
  const f = Math.max(0, Math.min(1, (summitFt - baseFt) / (height850Ft - baseFt)));
  return baseWind + f * (wind850 - baseWind);
}

const round1 = (x: number) => Math.round(x * 10) / 10;
const n = (x: number | null | undefined, fallback = 0) => (x === null || x === undefined || Number.isNaN(x) ? fallback : x);

/** Turn an Open-Meteo hourly response (+ optional NWS hourly) into HourConditions. */
export function normalizeHours(om: OpenMeteoResponse, baseFt: number, summitFt: number, nws: NwsHourly | null): HourConditions[] {
  const h = om.hourly;
  const visUnit = om.hourly_units.visibility ?? "m";
  const nwsByHour = new Map<number, number>();
  for (const p of nws?.properties.periods ?? []) {
    nwsByHour.set(Math.floor(new Date(p.startTime).getTime() / 3_600_000), p.temperatureUnit === "C" ? p.temperature * 1.8 + 32 : p.temperature);
  }

  return h.time.map((sec, i) => {
    const d = new Date(sec * 1000);
    const tempF = n(h.temperature_2m[i]);
    const wind = n(h.wind_speed_10m[i]);
    const code = Math.round(n(h.weather_code[i]));
    // Derived when the request skips them (10-variable limit, see openMeteo.ts):
    const precip = h.precipitation?.[i] ?? n(h.rain[i]) + n(h.snowfall[i]) / 10; // VERIFY: ~10:1 snow-to-water
    const feels = h.apparent_temperature?.[i] ?? windChillF(tempF, wind);
    const gust = Math.max(wind, n(h.wind_gusts_10m[i], wind));
    const height850 = h.geopotential_height_850hPa?.[i] ?? 1460; // typical 850 hPa height, m
    const sWind = summitWindMph(wind, baseFt, summitFt, h.wind_speed_850hPa[i], height850 * M_TO_FT);
    const gustFactor = Math.min(SUMMIT_WIND.maxGustFactor, wind > 0 ? gust / wind : SUMMIT_WIND.maxGustFactor);
    const sTemp = lapseTempF(tempF, baseFt, summitFt);
    const vis = h.visibility?.[i] ?? (code === 45 || code === 48 ? 500 : null); // fog codes → ~0.3 mi
    return {
      time: d.toISOString(),
      localHour: localParts(d).hour,
      tempF: round1(tempF),
      feelsLikeF: round1(feels ?? tempF),
      windMph: round1(wind),
      gustMph: round1(gust),
      windDirDeg: Math.round(n(h.wind_direction_10m[i])),
      precipProbPct: Math.round(n(h.precipitation_probability[i])),
      precipIn: Math.round(n(precip) * 100) / 100,
      rainIn: Math.round(n(h.rain[i]) * 100) / 100,
      snowIn: Math.round(n(h.snowfall[i]) * 100) / 100,
      cloudPct: Math.round(n(h.cloud_cover[i])),
      visibilityMi: vis === null ? null : round1(visUnit === "ft" ? vis / 5280 : vis / 1609.34),
      weatherCode: code,
      summitTempF: round1(sTemp),
      summitWindMph: round1(sWind),
      // Never below the base gust: exposed summits are at least as gusty as the base.
    summitGustMph: round1(Math.max(gust, sWind * gustFactor)),
      summitWindChillF: round1(windChillF(sTemp, sWind)),
      nwsTempF: nwsByHour.get(Math.floor(sec / 3600)) ?? null,
    };
  });
}

function summarize(day: HourConditions[], all: HourConditions[], date: string): DaySummary {
  const sum = (f: (x: HourConditions) => number) => Math.round(day.reduce((a, x) => a + f(x), 0) * 100) / 100;
  const min = (f: (x: HourConditions) => number) => Math.min(...day.map(f));
  const max = (f: (x: HourConditions) => number) => Math.max(...day.map(f));

  // 72 h of snowfall ending at the cutoff hour on this date.
  const cutoffIdx = all.findIndex((x) => localParts(new Date(x.time)).date === date && x.localHour === SNOW_72H_CUTOFF_HOUR);
  const snow72 = cutoffIdx >= 72 ? all.slice(cutoffIdx - 72, cutoffIdx).reduce((a, x) => a + x.snowIn, 0) : null;

  // Hours since the last rain before this day starts.
  const firstIdx = all.indexOf(day[0]);
  let hoursSinceRain: number | null = null;
  for (let i = firstIdx - 1; i >= 0; i--) {
    if (all[i].rainIn > 0) {
      hoursSinceRain = firstIdx - i;
      break;
    }
  }

  return {
    minTempF: min((x) => x.tempF),
    maxTempF: max((x) => x.tempF),
    maxWindMph: max((x) => x.windMph),
    maxGustMph: max((x) => x.gustMph),
    maxPrecipProbPct: max((x) => x.precipProbPct),
    totalPrecipIn: sum((x) => x.precipIn),
    totalRainIn: sum((x) => x.rainIn),
    totalSnowIn: sum((x) => x.snowIn),
    avgCloudPct: Math.round(day.reduce((a, x) => a + x.cloudPct, 0) / day.length),
    summitMinTempF: min((x) => x.summitTempF),
    summitMaxGustMph: max((x) => x.summitGustMph),
    summitMinWindChillF: min((x) => x.summitWindChillF),
    snowLast72hIn: snow72 === null ? 0 : Math.round(snow72 * 10) / 10,
    hoursSinceRain,
  };
}

/**
 * Group hours into local calendar days, from today forward (FORECAST_DAYS days).
 * Past hours are still used for "snow last 72h" and "hours since rain".
 */
export function buildDays(hours: HourConditions[], sunFor: (date: string) => SunTimes, today: string): DayConditions[] {
  const byDate = new Map<string, HourConditions[]>();
  for (const h of hours) {
    const { date } = localParts(new Date(h.time));
    if (date < today) continue;
    const list = byDate.get(date) ?? [];
    list.push(h);
    byDate.set(date, list);
  }
  return [...byDate.entries()]
    .filter(([, list]) => list.length >= 12) // drop a partial last day
    .slice(0, FORECAST_DAYS)
    .map(([date, list]) => ({ date, ...sunFor(date), hours: list, summary: summarize(list, hours, date) }));
}
