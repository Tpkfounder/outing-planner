// "Today's best" (spec Flow C, Milestone 6): the best outing today and this coming weekend,
// near the user's home base. Uses the same engine as chat plans.
import { ACTIVITIES, type ActivityKey } from "./activities";
import { localParts } from "./conditions/normalize";
import type { ScoredOption, TripRequest } from "./engine/types";
import { runPlan } from "./planService";

export type BestPick = {
  activity: ActivityKey;
  date: string;
  name: string;
  route: string | null;
  score: number;
  label: ScoredOption["result"]["label"];
  driveMinutes: number;
  reason: string;
  request: TripRequest;
};

const baseRequest = (date: string, dateFlex: TripRequest["dateFlex"]): TripRequest => ({
  activities: ACTIVITIES.map((a) => a.key),
  date,
  dateFlex,
  start: null,
  maxDriveMinutes: null,
  mustBeBackBy: null,
  earliestDeparture: null,
  difficulty: "any",
  groupNotes: [],
  passes: [],
  preferences: [],
  missingFields: [],
    places: [],
});

function pick(o: ScoredOption, request: TripRequest): BestPick {
  const strongest = [...o.result.factors].filter((f) => f.weight >= 10).sort((a, b) => b.weight * b.score - a.weight * a.score)[0];
  return {
    activity: o.candidate.activity,
    date: o.date,
    name: o.candidate.location.name,
    route: o.candidate.route?.routeName ?? null,
    score: o.result.score,
    label: o.result.label,
    driveMinutes: o.candidate.driveMinutes,
    reason: o.result.hardStops[0] ?? strongest?.reason ?? "",
    request: { ...request, activities: [o.candidate.activity], date: o.date, dateFlex: "exact" },
  };
}

export async function getTodaysBest(): Promise<{ today: BestPick[]; weekend: BestPick | null; mode: "mock" | "live"; homeLabel: string }> {
  const today = localParts(new Date()).date;
  const todayReq = baseRequest(today, "exact");
  const run = await runPlan(todayReq);
  const todayPicks = run.byActivity.filter((p) => p.best).map((p) => pick(p.best!, todayReq));

  // Coming weekend (skip when today is already Sunday and the weekend is over after today).
  const weekendReq = baseRequest(today, "weekend");
  const wk = await runPlan(weekendReq);
  const best = wk.byActivity
    .map((p) => p.best)
    .filter((o): o is ScoredOption => o !== null)
    .sort((a, b) => b.result.score - a.result.score)[0];

  return {
    today: todayPicks.sort((a, b) => b.score - a.score),
    weekend: best ? pick(best, weekendReq) : null,
    mode: run.mode,
    homeLabel: run.start.label,
  };
}
