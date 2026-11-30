// Fixture generator for mock mode (USE_MOCK_DATA=true).
// Produces deterministic, plausible Northeast weather in the SAME SHAPE as the real
// API responses, so the normalizer and everything after it runs the same code path.
// The numbers are synthetic: never show them to users as a forecast.
import { LAPSE_RATE_F_PER_1000FT } from "../config";

const HOUR_MS = 3600 * 1000;

/** Small deterministic hash → [0, 1). Same inputs always give the same "noise". */
function noise(...parts: number[]): number {
  let h = 2166136261;
  for (const p of parts) {
    h ^= Math.round(p * 1000);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

export type MockHour = {
  timeSec: number;
  tempF: number;
  feelsF: number;
  precipProb: number;
  precipIn: number;
  rainIn: number;
  snowIn: number;
  cloudPct: number;
  visibilityM: number;
  weatherCode: number;
  windMph: number;
  gustMph: number;
  windDir: number;
  wind850Mph: number;
  dir850: number;
  height850M: number;
};

/** Hourly synthetic weather for a point, starting at `startMs` (UTC, on the hour). */
export function mockHours(lat: number, lon: number, elevationFt: number, startMs: number, hours: number): MockHour[] {
  const phase = noise(lat, lon) * Math.PI * 2;
  const out: MockHour[] = [];
  for (let i = 0; i < hours; i++) {
    const t = startMs + i * HOUR_MS;
    const d = new Date(t);
    const doy = (Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 0)) / 86400000;
    const localHour = (d.getUTCHours() - 5 + 24) % 24; // ≈ Eastern time; fine for fake data
    const days = t / (24 * HOUR_MS);

    const seasonal = 49 - (lat - 41) * 2.5 + 23 * Math.cos((2 * Math.PI * (doy - 200)) / 365);
    const diurnal = 7 * Math.sin((2 * Math.PI * (localHour - 9)) / 24);
    const synoptic = 8 * Math.sin((2 * Math.PI * days) / 4.5 + phase);
    const tempF = seasonal + diurnal + synoptic - (elevationFt / 1000) * LAPSE_RATE_F_PER_1000FT + (noise(lat, lon, t) - 0.5) * 3;

    const wet = Math.sin((2 * Math.PI * days) / 4.5 + phase + 1.2);
    const raining = wet > 0.55;
    const precipIn = raining ? +(0.02 + 0.1 * (wet - 0.55) * 2 * noise(t, lon)).toFixed(2) : 0;
    const snowy = tempF <= 33;
    const windMph = 5 + 7 * (1 - Math.abs(wet)) + noise(t, lat) * 6;
    const windDir = (290 + 50 * Math.sin((2 * Math.PI * days) / 4.5 + phase) + 360) % 360;

    out.push({
      timeSec: t / 1000,
      tempF: +tempF.toFixed(1),
      feelsF: +(tempF - windMph * 0.4).toFixed(1),
      precipProb: Math.round(Math.max(0, Math.min(95, 15 + 80 * wet))),
      precipIn,
      rainIn: snowy ? 0 : precipIn,
      snowIn: snowy ? +(precipIn * 10).toFixed(2) : 0,
      cloudPct: Math.round(Math.max(5, Math.min(100, 45 + 55 * wet))),
      visibilityM: raining ? 4000 : 24000,
      weatherCode: raining ? (snowy ? 73 : 63) : wet > 0.2 ? 3 : 1,
      windMph: +windMph.toFixed(1),
      gustMph: +(windMph * 1.6).toFixed(1),
      windDir: Math.round(windDir),
      wind850Mph: +(windMph * 1.8 + 5).toFixed(1),
      dir850: Math.round((windDir + 15) % 360),
      height850M: 1480,
    });
  }
  return out;
}

/** Straight-line distance in miles (haversine). */
export function milesBetween(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const R = 3958.8;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export const COMPASS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
export const degToCompass = (deg: number) => COMPASS[Math.round(deg / 22.5) % 16];
