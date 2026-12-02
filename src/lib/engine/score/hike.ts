// Hike score (spec 6.3). Pure.
import { HIKE } from "../../config";
import type { DayConditions } from "../../conditions/types";
import type { Candidate, Factor, HikeRoute, ScoreResult, Timing, TripRequest } from "../types";
import {
  avg,
  commonAdjustments,
  curve,
  finalize,
  inSeason,
  isThunder,
  isWeekend,
  maxOf,
  minOf,
  minutesBetween,
  sumOf,
  wants,
  windowHours,
} from "./common";

const r0 = (x: number) => Math.round(x);

export function isMudSeason(c: Candidate, date: string, summitFt: number): boolean {
  const m = HIKE.mudSeason;
  const inArea = (m.states as readonly string[]).includes(c.location.state) || (m.regions as readonly string[]).includes(c.location.region);
  return inArea && summitFt >= m.minElevationFt && inSeason(date, m.from, m.to);
}

export function scoreHike(c: Candidate, day: DayConditions, timing: Timing, r: TripRequest): ScoreResult {
  const w = HIKE.weights;
  const route = c.route as HikeRoute;
  const hours = windowHours(day.hours, new Date(timing.startActivity), new Date(timing.activityEnd));
  const s = day.summary;
  const factors: Factor[] = [];
  const hardStops: string[] = [];
  const warnings: string[] = [];
  const aboveTreeline = route.exposure === "above_treeline";
  const summitFt = route.summitElevationFt ?? c.location.elevationSummitFt ?? c.location.elevationBaseFt;

  // Precipitation during the hike
  const prob = maxOf(hours.map((h) => h.precipProbPct));
  const amount = sumOf(hours.map((h) => h.precipIn));
  factors.push({
    key: "precipitation",
    name: "Precipitation",
    weight: w.precipitation,
    score: Math.max(0, curve(HIKE.precipProbCurve, prob) - amount * HIKE.precipAmountPenaltyPerIn),
    reason: prob < 15 ? "Dry during your hike" : `${prob}% chance${amount > 0 ? `, ${amount.toFixed(2)} in. expected` : ""} during your hike`,
  });

  // Summit wind (double weight above treeline)
  const gust = maxOf(hours.map((h) => h.summitGustMph));
  factors.push({
    key: "summitWind",
    name: "Summit wind",
    weight: w.summitWind * (aboveTreeline ? HIKE.aboveTreelineWindMultiplier : 1),
    score: curve(HIKE.summitGustCurve, gust),
    reason: `Gusts to ${r0(gust)} mph at ${summitFt.toLocaleString()} ft${aboveTreeline ? " (above treeline)" : ""}`,
  });

  // Temperature / wind chill at the summit
  const chill = minOf(hours.map((h) => h.summitWindChillF));
  const hot = maxOf(hours.map((h) => h.tempF));
  const cold = curve(HIKE.windChillCurve, chill);
  const heat = curve(HIKE.heatCurve, hot);
  factors.push({
    key: "temperature",
    name: "Temperature / wind chill",
    weight: w.temperature,
    score: Math.min(cold, heat),
    reason: heat < cold ? `Up to ${r0(hot)}°F at the trailhead` : `${r0(chill)}°F wind chill at the summit`,
  });

  // Sky / visibility (weighted up when the user wants views)
  const cloud = avg(hours.map((h) => h.cloudPct));
  const vis = hours.map((h) => h.visibilityMi).filter((v): v is number => v !== null);
  const fog = vis.length > 0 && Math.min(...vis) < 1;
  factors.push({
    key: "sky",
    name: "Sky / views",
    weight: w.sky * (wants(r, ["view"]) ? HIKE.viewsSkyMultiplier : 1),
    score: Math.max(0, curve(HIKE.cloudCurve, cloud) - (fog ? 30 : 0)),
    reason: `${cloud < 30 ? "Mostly clear" : cloud < 70 ? "Partly cloudy" : "Cloudy"} (${r0(cloud)}% cover)${fog ? ", fog likely" : ""}`,
  });

  // Daylight fit
  const buffer = minutesBetween(new Date(timing.activityEnd), new Date(timing.sunset));
  factors.push({
    key: "daylight",
    name: "Daylight fit",
    weight: w.daylight,
    score: buffer < 0 ? 0 : curve(HIKE.daylightBufferCurve, buffer),
    reason: buffer >= 0 ? `Done about ${(buffer / 60).toFixed(1)} h before sunset` : "Ends after sunset",
  });

  // Trail surface
  let surface = 100;
  let surfaceReason = "Dry trail expected";
  const month = Number(day.date.slice(5, 7));
  const winterMonth = month === 12 || month <= 3;
  const icy = s.snowLast72hIn >= 1 || (s.summitMinTempF < 32 && s.totalSnowIn > 0) || (winterMonth && s.summitMinTempF < 28);
  if (icy) {
    surface = r.difficulty === "easy" ? 40 : 65;
    surfaceReason = "Snow or ice likely up high; microspikes needed";
  } else if (s.hoursSinceRain !== null && s.hoursSinceRain < 24) {
    surface = 60;
    surfaceReason = "Muddy and slick after recent rain";
  }
  if (isMudSeason(c, day.date, summitFt)) {
    surface = Math.min(surface, 40);
    surfaceReason = "Mud season: agencies ask hikers to avoid high trails";
    warnings.push("Mud season: land managers ask hikers to avoid high-elevation trails until they dry out.");
  }
  factors.push({ key: "surface", name: "Trail surface", weight: w.surface, score: surface, reason: surfaceReason });

  // Crowds
  const weekend = isWeekend(day.date);
  factors.push({
    key: "crowds",
    name: "Crowds",
    weight: w.crowds * (wants(r, ["crowd"]) ? 2 : 1),
    score: weekend ? HIKE.crowd.weekend : HIKE.crowd.weekday,
    reason: weekend ? "Weekend: lot may fill early" : "Weekday, quieter",
  });

  // Hard stops
  if (route.exposure !== "sheltered" && hours.some((h) => isThunder(h.weatherCode))) hardStops.push("Thunderstorms forecast on an exposed route");
  if (aboveTreeline && chill < HIKE.hardStopWindChillAboveTreeline) hardStops.push(`Wind chill ${r0(chill)}°F above treeline`);

  const penalties = commonAdjustments(c, r, timing, hardStops, warnings, day.date);
  return finalize(factors, penalties, hardStops, warnings);
}
