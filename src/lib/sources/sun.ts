// Sunrise / sunset, calculated locally with suncalc (no API, works offline).
import * as SunCalc from "suncalc";

export type SunTimes = { sunrise: string; sunset: string }; // ISO, UTC

/** `date` is a local calendar date "YYYY-MM-DD" (America/New_York). */
export function getSunTimes(lat: number, lon: number, date: string): SunTimes {
  // 16:00 UTC is late morning in New York in both EST and EDT, so suncalc picks the right day.
  const t = SunCalc.getTimes(new Date(`${date}T16:00:00Z`), lat, lon);
  // suncalc returns null only near the poles; never in the Northeast, but keep the types honest.
  if (!t.sunrise || !t.sunset) throw new Error(`no sunrise/sunset for ${lat},${lon} on ${date}`);
  return { sunrise: t.sunrise.toISOString(), sunset: t.sunset.toISOString() };
}
