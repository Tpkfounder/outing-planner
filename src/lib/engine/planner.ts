// Planner: orchestrates timing → score → backup → gear for every candidate (spec 6, Flow A
// steps 6–9). Pure: candidates (with conditions and drive times) in, plan out.
import { ACTIVITIES, type ActivityKey } from "../activities";
import type { DayConditions } from "../conditions/types";

import { chooseBackup } from "./backup";
import { buildGear, buildLogistics } from "./gear";
import { dayOfWeek } from "./score/common";
import { scoreHike } from "./score/hike";
import { scoreRide } from "./score/ride";
import { scoreSki } from "./score/ski";
import { computeTiming } from "./timing";
import type { ActivityPlan, Candidate, PlanResult, ScoredOption, TripRequest } from "./types";

const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Which dates to consider for the request (spec 5: date + dateFlex). */
export function resolveDates(r: TripRequest, today: string, available: string[]): string[] {
  const base = r.date ?? today;
  let dates: string[];
  if (r.dateFlex === "weekend") {
    const dow = dayOfWeek(base);
    const sat = dow === 0 ? addDays(base, -1) : addDays(base, (6 - dow + 7) % 7);
    dates = [sat, addDays(sat, 1)].filter((d) => d >= today);
  } else if (r.dateFlex === "any_day_this_week") {
    dates = Array.from({ length: 7 }, (_, i) => addDays(base, i));
  } else {
    dates = [base];
  }
  const ok = dates.filter((d) => available.includes(d));
  return ok.length ? ok : dates.slice(0, 1);
}

/** Score one candidate on one date. Returns null if there is no forecast for that date. */
export function scoreOption(c: Candidate, date: string, r: TripRequest): ScoredOption | null {
  const i = c.days.findIndex((d) => d.date === date);
  if (i < 0) return null;
  const day = c.days[i];
  const prev: DayConditions | null = i > 0 ? c.days[i - 1] : null;
  const timing = computeTiming(c, day, r);
  const result =
    c.activity === "ski" ? scoreSki(c, day, prev, timing, r) : c.activity === "hike" ? scoreHike(c, day, timing, r) : scoreRide(c, day, prev, timing, r);
  return { candidate: c, date, timing, result };
}

const byScore = (a: ScoredOption, b: ScoredOption) => b.result.score - a.result.score || a.candidate.driveMinutes - b.candidate.driveMinutes;

/** Best route per location, so "other options" shows 5 different places. */
function distinctLocations(options: ScoredOption[]): ScoredOption[] {
  const seen = new Set<number>();
  return options.filter((o) => {
    if (seen.has(o.candidate.location.id)) return false;
    seen.add(o.candidate.location.id);
    return true;
  });
}

export function planActivity(activity: ActivityKey, candidates: Candidate[], dates: string[], r: TripRequest): ActivityPlan {
  const ranked = candidates
    .filter((c) => c.activity === activity)
    .flatMap((c) => dates.map((d) => scoreOption(c, d, r)))
    .filter((o): o is ScoredOption => o !== null)
    .sort(byScore);
  const best = ranked[0] ?? null;
  if (!best) return { activity, best: null, backup: { type: "none", reason: "No places found within your drive limit." }, options: [], gear: [], logistics: null };
  return {
    activity,
    best,
    backup: chooseBackup(best, ranked),
    options: distinctLocations(ranked).slice(0, 5),
    gear: buildGear(best, r),
    logistics: buildLogistics(best),
  };
}

const activityName = (a: ActivityKey) => ({ ski: "Skiing", hike: "Hiking", ride: "Road cycling" })[a];

/** One-line verdict comparing the best of each activity (spec 6.7). Deterministic, no LLM. */
export function verdict(plans: ActivityPlan[]): { winner: ActivityKey | null; verdict: string | null } {
  const withBest = plans.filter((p) => p.best).sort((a, b) => (b.best?.result.score ?? 0) - (a.best?.result.score ?? 0));
  const top = withBest[0];
  if (!top?.best) return { winner: null, verdict: null };
  if (withBest.length < 2) return { winner: top.activity, verdict: null };
  const runner = withBest[1].best!;
  // Winner's biggest strength (weight × score); runner-up's biggest weakness or hard stop.
  const strongest = [...top.best.result.factors].filter((f) => f.weight >= 10).sort((a, b) => b.weight * b.score - a.weight * a.score)[0];
  const weakest = runner.result.hardStops[0] ?? [...runner.result.factors].filter((f) => f.weight >= 10).sort((a, b) => a.score - b.score)[0]?.reason;
  const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
  const day = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long" }).format(new Date(`${top.best.date}T12:00:00Z`));
  const runnerName = activityName(withBest[1].activity).toLowerCase();
  return {
    winner: top.activity,
    verdict:
      `${activityName(top.activity)} wins ${day} at ${top.best.candidate.location.name} (${top.best.result.score}): ${lowerFirst(strongest?.reason ?? "best conditions")}. ` +
      `Best ${runnerName} option scores ${runner.result.score}: ${lowerFirst(weakest ?? "worse conditions")}.`,
  };
}

/** The full plan: best option, backup, top 5, gear and logistics for each requested activity. */
export function plan(r: TripRequest, candidates: Candidate[], today: string): PlanResult {
  const available = candidates[0]?.days.map((d) => d.date) ?? [];
  const dates = resolveDates(r, today, available);
  const order = ACTIVITIES.map((a) => a.key).filter((k) => r.activities.includes(k));
  const byActivity = order.map((a) => planActivity(a, candidates, dates, r));
  return { request: r, dates, byActivity, ...verdict(byActivity) };
}
