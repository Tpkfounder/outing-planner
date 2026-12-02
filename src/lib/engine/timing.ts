// Timing engine (spec 6.4): leave-by, arrival, start, turnaround, end and home-by times.
// Pure. All instants are UTC Dates internally and ISO strings in the output.
import { DRIVE_BUFFER_MIN, EARLY_DEPARTURE_WARNING, HIKE, RIDE, SKI } from "../config";
import type { DayConditions } from "../conditions/types";
import { fmtTime } from "../format";
import { activeClosures, addMin, closureText, hasKids, localTime, minutesBetween } from "./score/common";
import type { Candidate, HikeRoute, RideRoute, Timing, TripRequest } from "./types";

const hhmm = (h: number) => `${String(Math.floor(h)).padStart(2, "0")}:${String(Math.round((h % 1) * 60)).padStart(2, "0")}`;
const hours = (min: number) => Math.round((min / 60) * 10) / 10;

/** Naismith's rule with the spec's multipliers (spec 6.4). Returns minutes. */
export function hikeDurationMin(route: HikeRoute, r: TripRequest, winter: boolean): number {
  let h = route.distanceMi / HIKE.naismith.mph + route.elevationGainFt / HIKE.naismith.ftPerHour;
  h *= HIKE.difficultyFactor[route.difficulty];
  if (hasKids(r)) h *= HIKE.kidsFactor;
  if (winter) h *= HIKE.winterFactor;
  return Math.round(h * 60);
}

/** Ride time: distance at avg speed + climbing, plus stops (spec 6.4). Returns minutes. */
export function rideDurationMin(route: RideRoute): number {
  const moving = route.distanceMi / RIDE.avgSpeedMph + route.elevationGainFt / RIDE.climbFtPerHour;
  return Math.round(moving * 60 * (1 + RIDE.stopMinPerHour / 60));
}

/** Winter conditions for the hike pace factor: freezing summit, recent snow, or Dec–Mar. */
export function isWinter(day: DayConditions): boolean {
  const m = Number(day.date.slice(5, 7));
  return day.summary.summitMinTempF < 32 || day.summary.snowLast72hIn >= 0.5 || m === 12 || m <= 3;
}

type Frame = {
  date: string;
  drive: number;
  sunrise: Date;
  sunset: Date;
  earliest: Date | null;
  mustBack: Date | null;
  warnings: string[];
};

function frame(c: Candidate, day: DayConditions, r: TripRequest, drive: number): Frame {
  return {
    date: day.date,
    drive,
    sunrise: new Date(day.sunrise),
    sunset: new Date(day.sunset),
    earliest: r.earliestDeparture ? localTime(day.date, r.earliestDeparture) : null,
    mustBack: r.mustBeBackBy ? localTime(day.date, r.mustBeBackBy) : null,
    warnings: [],
  };
}

function build(f: Frame, start: Date, end: Date, extra: Partial<Timing> = {}): Timing {
  const leaveBy = addMin(start, -(f.drive + DRIVE_BUFFER_MIN));
  return {
    leaveBy: leaveBy.toISOString(),
    arrive: addMin(leaveBy, f.drive).toISOString(),
    startActivity: start.toISOString(),
    activityEnd: end.toISOString(),
    homeBy: addMin(end, f.drive + (f.drive > 0 ? DRIVE_BUFFER_MIN : 0)).toISOString(),
    driveMinutes: f.drive,
    activityHours: hours(minutesBetween(start, end)),
    sunrise: f.sunrise.toISOString(),
    sunset: f.sunset.toISOString(),
    warnings: f.warnings,
    infeasible: null,
    ...extra,
  };
}

/** Latest start that still gets you home by mustBack (or null if no deadline). */
function latestStartForDeadline(f: Frame, durationMin: number): Date | null {
  return f.mustBack ? addMin(f.mustBack, -(durationMin + f.drive + DRIVE_BUFFER_MIN)) : null;
}

/** Earliest start allowed by earliestDeparture. */
function earliestStart(f: Frame): Date | null {
  return f.earliest ? addMin(f.earliest, f.drive + DRIVE_BUFFER_MIN) : null;
}

function skiTiming(c: Candidate, f: Frame): Timing {
  const ski = c.location.ski ?? { typicalOpenHour: 9, typicalCloseHour: 16 };
  let start = addMin(localTime(f.date, hhmm(ski.typicalOpenHour)), SKI.startAfterOpenMin);
  // Day plan: night-skiing areas still default to a daytime session.
  const closeHour = Math.min(ski.typicalCloseHour, SKI.dayCloseHour);
  let end = addMin(localTime(f.date, hhmm(closeHour)), -SKI.endBeforeCloseMin);
  const fullDay = minutesBetween(start, end);

  const minStart = earliestStart(f);
  if (minStart && minStart > start) {
    f.warnings.push(`Later start (${fmtTime(minStart.toISOString())}) to match your earliest departure.`);
    start = minStart;
  }
  if (f.mustBack) {
    const latestEnd = addMin(f.mustBack, -(f.drive + DRIVE_BUFFER_MIN));
    if (latestEnd < end) {
      end = latestEnd;
      const cut = Math.round(fullDay - minutesBetween(start, end));
      f.warnings.push(`Ski day shortened by ${cut} min to get you home by ${fmtTime(f.mustBack.toISOString())}.`);
    }
  }
  const t = build(f, start, end);
  if (minutesBetween(start, end) < SKI.minSkiHours * 60) {
    t.infeasible = `Can't fit ${SKI.minSkiHours} hours of skiing and still be home by ${f.mustBack ? fmtTime(f.mustBack.toISOString()) : "your deadline"}`;
  }
  return t;
}

function hikeTiming(c: Candidate, day: DayConditions, r: TripRequest, f: Frame): Timing {
  // A gated road in season adds round-trip miles on flat-ish road walking.
  const extra = activeClosures(c, day.date).filter((x) => x.effect === "extra_miles");
  const extraMi = extra.reduce((a, x) => a + (x.extraMiles ?? 0), 0);
  for (const x of extra) f.warnings.push(`Adds about ${x.extraMiles} miles round trip: ${closureText(x)}.`);
  const base = c.route as HikeRoute;
  const route: HikeRoute = extraMi > 0 ? { ...base, distanceMi: base.distanceMi + extraMi } : base;
  const winter = isWinter(day);
  const dur = hikeDurationMin(route, r, winter);
  const ascent = dur * (1 - HIKE.descentShare);
  const turnaround = addMin(f.sunset, -(dur * HIKE.descentShare + HIKE.safetyBufferMin));
  if (winter) f.warnings.push(`Winter pace applied (×${HIKE.winterFactor}): about ${hours(dur)} hours on trail.`);

  let start = localTime(f.date, HIKE.defaultStart);
  if (start < f.sunrise) start = f.sunrise;
  const minStart = earliestStart(f);
  if (minStart && minStart > start) start = minStart;

  // Must reach the high point by the turnaround time.
  if (addMin(start, ascent) > turnaround) start = addMin(turnaround, -ascent);
  // Must be home by the deadline.
  const latest = latestStartForDeadline(f, dur);
  if (latest && latest < start) start = latest;

  const end = addMin(start, dur);
  const t = build(f, start, end, { turnaroundBy: turnaround.toISOString() });
  if (start < f.sunrise) {
    t.infeasible = `Not enough daylight: about ${hours(dur)} hours needed, and you'd have to start before sunrise`;
  } else if (minStart && start < minStart) {
    t.infeasible = f.mustBack
      ? `Can't finish this route and be home by ${fmtTime(f.mustBack.toISOString())} with your departure time`
      : "Not enough daylight after your earliest departure";
  }
  return t;
}

function rideTiming(c: Candidate, day: DayConditions, f: Frame): Timing {
  const route = c.route as RideRoute;
  const dur = rideDurationMin(route);
  let start = localTime(f.date, RIDE.defaultStart);
  const latestByDaylight = addMin(f.sunset, -dur);
  const latestAllowed = new Date(Math.min(localTime(f.date, RIDE.latestStart).getTime(), latestByDaylight.getTime()));

  // Cold morning: wait for the first hour at or above RIDE.minStartTempF.
  const startHour = day.hours.find((h) => new Date(h.time) <= start && addMin(new Date(h.time), 60) > start);
  if (startHour && startHour.tempF < RIDE.minStartTempF) {
    const warm = day.hours.find((h) => new Date(h.time) > start && new Date(h.time) <= latestAllowed && h.tempF >= RIDE.minStartTempF);
    if (warm) {
      start = new Date(warm.time);
      f.warnings.push(`Start pushed to ${fmtTime(start.toISOString())} to wait for roads above ${RIDE.minStartTempF}°F.`);
    }
  }
  const minStart = earliestStart(f);
  if (minStart && minStart > start) start = minStart;
  const latest = latestStartForDeadline(f, dur);
  if (latest && latest < start) start = latest;
  if (start > latestByDaylight) start = latestByDaylight;

  const end = addMin(start, dur);
  if (f.drive === 0) f.warnings.push("Ride starts from home, no drive.");
  const extra: Partial<Timing> = { fromHome: f.drive === 0 };
  if (route.routeType === "out_and_back") extra.turnaroundBy = addMin(start, dur / 2).toISOString();
  const t = build(f, start, end, extra);
  if (start < f.sunrise) t.infeasible = `Not enough daylight for about ${hours(dur)} hours of riding`;
  else if (minStart && start < minStart) t.infeasible = `Can't fit this ride and be home by ${f.mustBack ? fmtTime(f.mustBack.toISOString()) : "your deadline"}`;
  return t;
}

/** Timing for one candidate on one day. */
export function computeTiming(c: Candidate, day: DayConditions, r: TripRequest): Timing {
  const fromHome = c.activity === "ride" && c.driveMinutes <= RIDE.fromHomeMaxDriveMin;
  const f = frame(c, day, r, fromHome ? 0 : c.driveMinutes);
  const t = c.activity === "ski" ? skiTiming(c, f) : c.activity === "hike" ? hikeTiming(c, day, r, f) : rideTiming(c, day, f);
  if (!t.infeasible && new Date(t.leaveBy) < localTime(day.date, EARLY_DEPARTURE_WARNING)) {
    t.warnings.push(`Leaves at ${fmtTime(t.leaveBy)}; consider staying nearby the night before.`);
  }
  return t;
}
