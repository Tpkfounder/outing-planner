// Shared scoring helpers (spec 6.1). Pure functions only.
import { DISPLAY_TZ, DRIVE_PENALTY, HOLIDAYS, LABELS, NO_GO_MAX, PREFERENCE, type Curve } from "../../config";
import type { HourConditions } from "../../conditions/types";
import type { Candidate, Closure, Difficulty, Factor, Label, ScoreResult, Timing, TripRequest } from "../types";

export const clamp = (lo: number, hi: number, x: number) => Math.max(lo, Math.min(hi, x));

/** Piecewise-linear lookup on a curve of [input, points] pairs (sorted by input). */
export function curve(c: Curve, x: number): number {
  if (x <= c[0][0]) return c[0][1];
  for (let i = 1; i < c.length; i++) {
    const [x1, y1] = c[i];
    if (x <= x1) {
      const [x0, y0] = c[i - 1];
      return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
    }
  }
  return c[c.length - 1][1];
}

export function labelFor(score: number): Label {
  if (score >= LABELS.GREAT) return "GREAT";
  if (score >= LABELS.GOOD) return "GOOD";
  if (score >= LABELS.MARGINAL) return "MARGINAL";
  if (score >= LABELS.POOR) return "POOR";
  return "NO-GO";
}

/**
 * score = clamp(0, 100, weighted_sum(factors) − penalties). Any hard stop caps the score at
 * NO_GO_MAX. Factors are returned sorted by impact (weight × shortfall from 100).
 */
export function finalize(
  factors: Factor[],
  penalties: { reason: string; points: number }[],
  hardStops: string[],
  warnings: string[],
): ScoreResult {
  const weighted = factors.filter((f) => f.weight > 0);
  const totalWeight = weighted.reduce((a, f) => a + f.weight, 0);
  const weightedTotal = totalWeight > 0 ? weighted.reduce((a, f) => a + f.score * f.weight, 0) / totalWeight : 0;
  let score = clamp(0, 100, weightedTotal - penalties.reduce((a, p) => a + p.points, 0));
  if (hardStops.length > 0) score = Math.min(score, NO_GO_MAX);
  score = Math.round(score);
  const sorted = [...factors].sort((a, b) => b.weight * (100 - b.score) - a.weight * (100 - a.score));
  return {
    score,
    label: labelFor(score),
    factors: sorted.map((f) => ({ ...f, score: Math.round(f.score) })),
    weightedTotal: Math.round(weightedTotal),
    penalties: penalties.filter((p) => p.points !== 0).map((p) => ({ ...p, points: Math.round(p.points) })),
    hardStops,
    warnings,
  };
}

// ---------- time helpers (stored UTC, reasoned about in America/New_York) ----------

/** UTC offset of America/New_York at `utc`, in minutes (e.g. −300 in winter). */
function nyOffsetMinutes(utc: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: DISPLAY_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(utc);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  return Math.round((asUtc - utc.getTime()) / 60000);
}

/** Local wall-clock time on a local date → Date (UTC instant). */
export function localTime(date: string, hhmm: string): Date {
  const [h, m] = hhmm.split(":").map(Number);
  const naive = new Date(`${date}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00Z`);
  const offset = nyOffsetMinutes(naive);
  const guess = new Date(naive.getTime() - offset * 60000);
  // Re-check across a DST boundary.
  const offset2 = nyOffsetMinutes(guess);
  return offset2 === offset ? guess : new Date(naive.getTime() - offset2 * 60000);
}

export const addMin = (d: Date, min: number) => new Date(d.getTime() + min * 60000);
export const minutesBetween = (a: Date, b: Date) => (b.getTime() - a.getTime()) / 60000;

/** 0 = Sunday … 6 = Saturday, for a local date string. */
export const dayOfWeek = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();
export const mmdd = (date: string) => date.slice(5);
export const isHoliday = (date: string) => (HOLIDAYS as readonly string[]).includes(mmdd(date));
export const isWeekend = (date: string) => [0, 6].includes(dayOfWeek(date)) || isHoliday(date);

/** True if MM-DD of `date` falls in [from, to] (handles ranges that wrap the new year). */
export function inSeason(date: string, from: string, to: string): boolean {
  const d = mmdd(date);
  return from <= to ? d >= from && d <= to : d >= from || d <= to;
}

/** Hours of the day that overlap [start, end). Falls back to the hour containing start. */
export function windowHours(hours: HourConditions[], start: Date, end: Date): HourConditions[] {
  const inWin = hours.filter((h) => {
    const t = new Date(h.time).getTime();
    return t + 3600_000 > start.getTime() && t < end.getTime();
  });
  if (inWin.length > 0) return inWin;
  const first = hours.find((h) => new Date(h.time).getTime() <= start.getTime() && new Date(h.time).getTime() + 3600_000 > start.getTime());
  return first ? [first] : hours.slice(0, 1);
}

export const avg = (xs: number[]) => (xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : 0);
export const maxOf = (xs: number[]) => (xs.length ? Math.max(...xs) : 0);
export const minOf = (xs: number[]) => (xs.length ? Math.min(...xs) : 0);
export const sumOf = (xs: number[]) => xs.reduce((a, x) => a + x, 0);

/** Thunderstorm WMO codes (95–99). */
export const isThunder = (code: number) => code >= 95 && code <= 99;

// ---------- penalties shared by all activities ----------

export function drivePenalty(driveMinutes: number): { reason: string; points: number } {
  const over = Math.max(0, driveMinutes - DRIVE_PENALTY.freeMinutes);
  const points = Math.round(over / DRIVE_PENALTY.per) * DRIVE_PENALTY.points;
  return { reason: `${Math.round(driveMinutes)} min drive`, points };
}

const LEVEL: Record<Difficulty, number> = { easy: 0, moderate: 1, hard: 2, very_hard: 3 };

const mentions = (notes: string[], words: string[]) => notes.some((n) => words.some((w) => n.toLowerCase().includes(w)));
export const hasKids = (r: TripRequest) => mentions(r.groupNotes, ["kid", "child", "son", "daughter", "family", "toddler"]);
export const hasDog = (r: TripRequest) => mentions(r.groupNotes, ["dog", "pup"]);
export const wants = (r: TripRequest, words: string[]) => mentions(r.preferences, words);

/** Penalties for a mismatch between what was asked for and this candidate (spec 6.1). */
export function preferencePenalties(c: Candidate, r: TripRequest): { reason: string; points: number }[] {
  const out: { reason: string; points: number }[] = [];
  const diff = c.route?.difficulty;
  if (diff && r.difficulty !== "any") {
    const gap = Math.abs(LEVEL[diff] - LEVEL[r.difficulty]);
    if (gap === 1) out.push({ reason: `${diff.replace("_", " ")} vs ${r.difficulty} requested`, points: PREFERENCE.difficultyOffByOne });
    if (gap >= 2) out.push({ reason: `${diff.replace("_", " ")} vs ${r.difficulty} requested`, points: PREFERENCE.difficultyOffByTwo });
  }
  if (diff === "very_hard" && hasKids(r)) out.push({ reason: "Very hard route with kids", points: PREFERENCE.kidsOnVeryHard });
  if (hasDog(r) && c.location.tags.includes("no_dogs")) out.push({ reason: "No dogs allowed here", points: PREFERENCE.dogNotAllowed });
  if (c.activity === "ski" && r.passes.length > 0 && c.location.ski) {
    const honored = r.passes.some((p) => c.location.ski?.passAffiliations.some((a) => a.toLowerCase() === p.toLowerCase()));
    if (!honored) out.push({ reason: `Not on your ${r.passes.join("/")} pass`, points: PREFERENCE.passNotHonored });
  }
  if (wants(r, ["fire tower"]) && !c.location.tags.includes("fire_tower")) out.push({ reason: "No fire tower", points: PREFERENCE.missingWantedFeature });
  return out;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fmtMmdd = (mmdd: string) => `${MONTHS[Number(mmdd.slice(0, 2)) - 1]} ${Number(mmdd.slice(3))}`;

/** Closures in effect on `date` for a route (seasonal windows may wrap the new year). */
export function activeClosures(c: Candidate, date: string): Closure[] {
  return (c.route?.closures ?? []).filter((x) => inSeason(date, x.from, x.to));
}

export function closureText(x: Closure): string {
  return `${x.what} (about ${fmtMmdd(x.from)}–${fmtMmdd(x.to)}; check before you go)`;
}

/** Common finishing step for all activities: drive + preference penalties, closures, timing hard stop. */
export function commonAdjustments(c: Candidate, r: TripRequest, timing: Timing, hardStops: string[], warnings: string[], date?: string) {
  const penalties = [drivePenalty(c.driveMinutes), ...preferencePenalties(c, r)];
  if (date) {
    for (const x of activeClosures(c, date)) {
      if (x.effect === "closed") hardStops.unshift(`Closed for the season: ${closureText(x)}`);
    }
  }
  if (timing.infeasible) hardStops.unshift(timing.infeasible);
  if (!c.location.isActive) hardStops.unshift("Location marked closed");
  warnings.push(...timing.warnings);
  return penalties;
}
