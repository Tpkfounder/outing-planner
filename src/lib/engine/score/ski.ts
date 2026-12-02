// Ski score (spec 6.2). Pure.
import { SKI } from "../../config";
import type { DayConditions } from "../../conditions/types";
import type { Candidate, Factor, ScoreResult, Timing, TripRequest } from "../types";
import { avg, commonAdjustments, curve, dayOfWeek, finalize, inSeason, isHoliday, maxOf, minOf, sumOf, wants, windowHours } from "./common";

const r0 = (x: number) => Math.round(x);

export function scoreSki(c: Candidate, day: DayConditions, prevDay: DayConditions | null, timing: Timing, r: TripRequest): ScoreResult {
  const w = SKI.weights;
  const hours = windowHours(day.hours, new Date(timing.startActivity), new Date(timing.activityEnd));
  const s = day.summary;
  const factors: Factor[] = [];
  const hardStops: string[] = [];
  const warnings: string[] = [];

  // New snow, last 72 h
  factors.push({
    key: "newSnow72h",
    name: "New snow, last 72h",
    weight: w.newSnow72h,
    score: curve(SKI.newSnowCurve, s.snowLast72hIn),
    reason: s.snowLast72hIn >= 0.5 ? `${s.snowLast72hIn.toFixed(1)} in. in the last 72 hours` : "No new snow in the last 72 hours",
  });

  // Snow during the ski day
  const snowDay = sumOf(hours.map((h) => h.snowIn));
  factors.push({
    key: "snowDuringDay",
    name: "Snow during the day",
    weight: w.snowDuringDay,
    score: curve(SKI.snowDuringDayCurve, snowDay),
    reason: snowDay >= 0.1 ? `${snowDay.toFixed(1)} in. expected while you ski` : "No snow expected while you ski",
  });

  // Base / surface quality: hours since rain, reset by fresh snow; freeze–thaw caps it.
  let base = s.hoursSinceRain === null ? 85 : curve(SKI.baseQualityCurve, s.hoursSinceRain);
  let baseReason =
    s.hoursSinceRain === null
      ? "No recent rain"
      : s.hoursSinceRain < 24
        ? `Rain ${s.hoursSinceRain} hours before (firm or icy)`
        : `Last rain ${Math.round(s.hoursSinceRain / 24)} day${Math.round(s.hoursSinceRain / 24) === 1 ? "" : "s"} before`;
  if (s.snowLast72hIn >= SKI.resurfaceSnowIn) {
    base = Math.max(base, 80);
    baseReason = "Fresh snow over the base";
  } else if (prevDay && prevDay.summary.maxTempF > 36 && s.minTempF < 30) {
    base = Math.min(base, 50);
    baseReason = `Freeze–thaw: ${r0(prevDay.summary.maxTempF)}°F yesterday, ${r0(s.minTempF)}°F overnight (firm, icy)`;
  }
  factors.push({ key: "baseQuality", name: "Base quality", weight: w.baseQuality, score: base, reason: baseReason });

  // Temperature + wind chill
  const t = avg(hours.map((h) => h.tempF));
  const chill = minOf(hours.map((h) => h.summitWindChillF));
  let temp = curve(SKI.temperatureCurve, t);
  let tempReason = `${r0(t)}°F average at the base`;
  if (chill < SKI.windChillHard) {
    temp = Math.min(temp, 30);
    tempReason += `, ${r0(chill)}°F wind chill at the summit`;
  } else if (chill < SKI.windChillSoft) {
    temp = Math.min(temp, 60);
    tempReason += `, ${r0(chill)}°F wind chill at the summit`;
  } else if (t > 40) {
    tempReason += " (soft, slushy snow)";
  }
  factors.push({ key: "temperature", name: "Temperature", weight: w.temperature, score: temp, reason: tempReason });

  // Wind (lift-hold risk)
  const gust = maxOf(hours.map((h) => h.summitGustMph));
  const sustained = maxOf(hours.map((h) => h.summitWindMph));
  factors.push({
    key: "wind",
    name: "Wind",
    weight: w.wind,
    score: curve(SKI.gustCurve, gust),
    reason: `Summit gusts to ${r0(gust)} mph${gust > 35 ? ", lift holds likely" : gust > 25 ? ", some lift-hold risk" : ", low lift-hold risk"}`,
  });

  // Rain / freezing rain
  const rain = sumOf(hours.map((h) => h.rainIn));
  const freezingRain = hours.some((h) => h.rainIn > 0 && h.tempF <= 32);
  factors.push({
    key: "rain",
    name: "Rain / freezing rain",
    weight: w.rain,
    score: rain === 0 ? 100 : rain > 0.25 ? 10 : 30,
    reason: rain === 0 ? "No rain forecast" : `${rain.toFixed(2)} in. of rain while you ski`,
  });

  // Crowds
  const dow = dayOfWeek(day.date);
  let crowd: number = dow === 6 || isHoliday(day.date) ? SKI.crowd.saturdayOrHoliday : dow === 0 ? SKI.crowd.sunday : SKI.crowd.weekday;
  const small = (c.location.ski?.verticalFt ?? 9999) < SKI.crowd.smallHillVerticalFt;
  if (crowd < SKI.crowd.weekday && small) crowd -= SKI.crowd.smallHillExtra;
  const crowdWeight = wants(r, ["crowd"]) ? w.crowds * 2 : w.crowds;
  factors.push({
    key: "crowds",
    name: "Crowds",
    weight: crowdWeight,
    score: crowd,
    reason: crowd >= SKI.crowd.weekday ? "Weekday, quiet" : `${dow === 6 ? "Saturday" : dow === 0 ? "Sunday" : "Holiday"}, busy${small ? " (small hill near the city)" : ""}`,
  });

  // Mountain size (added 2026-11-30; see spec 6.2 note)
  const vert = c.location.ski?.verticalFt ?? null;
  factors.push({
    key: "mountainSize",
    name: "Mountain size",
    weight: vert === null ? 0 : w.mountainSize,
    score: vert === null ? 0 : curve(SKI.mountainSizeCurve, vert),
    reason: vert === null ? "Vertical unknown" : `${vert.toLocaleString()} ft vertical`,
  });

  // TODO(spec 6.2): resort-reported open terrain once a permitted source exists.
  factors.push({ key: "openTerrain", name: "Open terrain", weight: w.openTerrain, score: 0, reason: "Not available yet" });

  // Hard stops
  if (freezingRain) hardStops.push("Freezing rain during operating hours");
  if (sustained > SKI.hardStopSustainedWind) hardStops.push(`Sustained summit wind ${r0(sustained)} mph (lifts likely closed)`);
  if (!inSeason(day.date, SKI.season.opens, SKI.season.closes)) hardStops.push("Likely closed for the season");

  const penalties = commonAdjustments(c, r, timing, hardStops, warnings, day.date);
  if (rain > 0) {
    const p = SKI.rainPenalty;
    penalties.push({ reason: "Rain while you ski", points: Math.min(p.max, p.base + rain * p.perIn) });
  }
  return finalize(factors, penalties, hardStops, warnings);
}
