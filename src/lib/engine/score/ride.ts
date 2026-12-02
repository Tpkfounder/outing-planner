// Road cycling score (spec 6.3b). Pure.
import { LAPSE_RATE_F_PER_1000FT, RIDE } from "../../config";
import type { DayConditions, HourConditions } from "../../conditions/types";
import type { Candidate, Factor, RideRoute, ScoreResult, Timing, TripRequest } from "../types";
import { avg, commonAdjustments, curve, finalize, inSeason, isThunder, isWeekend, maxOf, minutesBetween, sumOf, windowHours } from "./common";

const r0 = (x: number) => Math.round(x);

/**
 * Wind vs route: headwind component (mph) on the way out and the way home.
 * Wind direction is where the wind comes FROM; heading is the direction of travel.
 * Positive = headwind, negative = tailwind.
 */
export function windComponents(windMph: number, windFromDeg: number, outboundHeadingDeg: number) {
  const rad = ((windFromDeg - outboundHeadingDeg) * Math.PI) / 180;
  const out = windMph * Math.cos(rad);
  return { outbound: out, home: -out };
}

export function scoreRide(c: Candidate, day: DayConditions, prevDay: DayConditions | null, timing: Timing, r: TripRequest): ScoreResult {
  const w = RIDE.weights;
  const route = c.route as RideRoute;
  const start = new Date(timing.startActivity);
  const hours = windowHours(day.hours, start, new Date(timing.activityEnd));
  const factors: Factor[] = [];
  const hardStops: string[] = [];
  const warnings: string[] = [];

  // Precipitation (wet roads count too)
  const prob = Math.max(...hours.map((h) => h.precipProbPct));
  const rain = sumOf(hours.map((h) => h.precipIn));
  const earlier: HourConditions[] = [...(prevDay?.hours ?? []), ...day.hours].filter((h) => {
    const t = new Date(h.time);
    return t < start && minutesBetween(t, start) <= 12 * 60;
  });
  const wetRoads = earlier.slice(-3).some((h) => h.rainIn > 0);
  factors.push({
    key: "precipitation",
    name: "Precipitation",
    weight: w.precipitation,
    score: Math.max(0, 100 - prob * 0.9 - rain * 80 - (wetRoads ? 20 : 0)),
    reason: prob < 15 && !wetRoads ? "Dry all ride" : `${prob}% chance of rain${wetRoads ? ", roads wet from earlier rain" : ""}`,
  });

  // Temperature (averaged between the start and the high point)
  const high = route.maxElevationFt ?? c.location.elevationBaseFt;
  const lapse = ((high - c.location.elevationBaseFt) / 2 / 1000) * LAPSE_RATE_F_PER_1000FT;
  const t = avg(hours.map((h) => h.tempF)) - lapse;
  factors.push({
    key: "temperature",
    name: "Temperature",
    weight: w.temperature,
    score: curve(RIDE.temperatureCurve, t),
    reason: `${r0(t)}°F average on the ride${lapse >= 3 ? ` (${r0(lapse * 2)}°F colder at the top)` : ""}`,
  });

  // Wind vs route heading
  const wind = avg(hours.map((h) => h.windMph));
  const dirs = hours.map((h) => (h.windDirDeg * Math.PI) / 180);
  const dir = (Math.atan2(avg(dirs.map(Math.sin)), avg(dirs.map(Math.cos))) * 180) / Math.PI;
  const comp = windComponents(wind, (dir + 360) % 360, route.outboundHeadingDeg);
  let windScore = curve(RIDE.windCurve, wind);
  let windReason = `${r0(wind)} mph wind`;
  if (route.routeType !== "point_to_point") {
    if (comp.home > RIDE.headwindHomeMph) {
      windScore -= RIDE.headwindHomePenalty;
      windReason += ": headwind on the way home";
    } else if (comp.home < -RIDE.headwindHomeMph) {
      windScore += RIDE.tailwindHomeBonus;
      windReason += ": tailwind on the way home";
    } else if (comp.outbound > RIDE.headwindHomeMph) {
      windReason += ": headwind on the way out, tailwind home";
    }
  }
  factors.push({ key: "wind", name: "Wind vs route", weight: w.wind, score: Math.max(0, Math.min(100, windScore)), reason: windReason });

  // Road surface: frost, recent rain, spring sand
  const coldBefore = earlier.slice(-6).some((h) => h.tempF <= 32);
  const recentPrecip = earlier.some((h) => h.precipIn > 0) || day.summary.snowLast72hIn >= 0.5;
  const firstHours = hours.slice(0, 2);
  let surface = 100;
  let surfaceReason = "Dry, clean roads";
  if (coldBefore && recentPrecip) {
    hardStops.push("Black ice risk: roads below freezing after recent precipitation");
    surface = 0;
    surfaceReason = "Black ice risk";
  } else if (firstHours.some((h) => h.tempF <= 32)) {
    surface = 30;
    surfaceReason = "Below freezing at the start; shaded corners may be icy";
  } else if (coldBefore) {
    surface = 60;
    surfaceReason = "Frosty morning; watch shaded corners";
  } else if (wetRoads) {
    surface = 55;
    surfaceReason = "Wet roads from earlier rain";
  } else if (inSeason(day.date, "03-01", "04-30")) {
    surface = 75;
    surfaceReason = "Spring sand on shoulders";
  }
  factors.push({ key: "surface", name: "Road surface", weight: w.surface, score: surface, reason: surfaceReason });

  // Daylight fit
  const buffer = minutesBetween(new Date(timing.activityEnd), new Date(timing.sunset));
  factors.push({
    key: "daylight",
    name: "Daylight fit",
    weight: w.daylight,
    score: buffer < 0 ? 0 : Math.min(100, 40 + buffer / 2),
    reason: buffer >= 0 ? `Done about ${(buffer / 60).toFixed(1)} h before sunset` : "Ends after sunset",
  });
  if (buffer >= 0 && buffer < RIDE.lightsWithinMinOfSunset) warnings.push("Finishes close to sunset: bring front and rear lights.");

  // Traffic
  const weekend = isWeekend(day.date);
  let traffic: number = RIDE.traffic[route.traffic];
  if (route.traffic === "high" && weekend) traffic = RIDE.traffic.weekendHigh;
  const foliage = weekend && c.location.tags.includes("views") && inSeason(day.date, RIDE.foliage.from, RIDE.foliage.to);
  if (foliage) traffic -= RIDE.traffic.foliageExtra;
  factors.push({
    key: "traffic",
    name: "Traffic",
    weight: w.traffic,
    score: traffic,
    reason: `${route.traffic[0].toUpperCase()}${route.traffic.slice(1)} traffic${weekend ? " on a weekend" : ""}${foliage ? ", foliage season" : ""}`,
  });

  // Sky
  const cloud = avg(hours.map((h) => h.cloudPct));
  factors.push({
    key: "sky",
    name: "Sky",
    weight: w.sky,
    score: Math.max(25, 100 - cloud * 0.7),
    reason: cloud < 30 ? "Mostly sunny" : cloud < 70 ? "Partly cloudy" : "Overcast",
  });

  // Hard stops
  if (hours.some((h) => isThunder(h.weatherCode))) hardStops.push("Thunderstorms during the ride");
  if (wind > RIDE.hardStopSustainedWind) hardStops.push(`Sustained wind ${r0(wind)} mph`);
  const sr = RIDE.summitRoadSeason;
  if (high >= sr.minElevationFt && !inSeason(day.date, sr.opens, sr.closes)) hardStops.push("Summit road likely closed for the season");
  if (maxOf(hours.map((h) => h.tempF)) < 20) hardStops.push("Too cold for a road ride (below 20°F all ride)");

  const penalties = commonAdjustments(c, r, timing, hardStops, warnings, day.date);
  return finalize(factors, penalties, hardStops, warnings);
}
