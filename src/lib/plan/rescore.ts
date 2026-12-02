// Flow B (spec section 2 + 3a): re-score saved plans when the app opens, record history,
// flag "Reconsider".
import { localParts } from "../conditions/normalize";
import { RESCORE_AFTER_HOURS } from "../config";
import { scoreOption } from "../engine/planner";
import type { Candidate, Factor } from "../engine/types";
import { templateSummary } from "../llm/summarize";
import { loadCandidates } from "../planService";
import { getPlan, listPlans, logEvent, putPlan, type HistoryPoint, type PlanRecord } from "./store";
import { slimOption, summaryFacts, type StoredActivity, type StoredOption } from "./stored";

export type { HistoryPoint } from "./store";

/** Score below which a saved plan is flagged "Reconsider" (spec Flow B). */
export const RECONSIDER_BELOW = 50;

/** "82 → 64: rain moving in (Rain 100 → 30)". Deterministic, from factor deltas. */
export function changeNote(prevScore: number | null, prevFactors: Factor[] | null, now: StoredOption, backup: StoredOption | null): string | null {
  if (prevScore === null || !prevFactors) return null;
  const delta = now.result.score - prevScore;
  if (Math.abs(delta) < 3) return `${prevScore} → ${now.result.score}: little change.`;
  const moves = now.result.factors
    .map((f) => {
      const before = prevFactors.find((p) => p.key === f.key);
      return before ? { f, d: (f.score - before.score) * f.weight, before: before.score } : null;
    })
    .filter((x): x is { f: Factor; d: number; before: number } => x !== null && x.d !== 0)
    .sort((a, b) => (delta < 0 ? a.d - b.d : b.d - a.d));
  const top = moves[0];
  // No factor moved → the conditions are the same and the difference is in penalties/settings.
  const why = now.result.hardStops[0] ?? (top ? `${top.f.reason} (${top.f.name} ${top.before} → ${top.f.score})` : "same conditions; scoring settings changed");
  const planB = delta < 0 && backup && backup.result.score > now.result.score ? ` Plan B: ${backup.location.name} (${backup.result.score}).` : "";
  return `${prevScore} → ${now.result.score}: ${why}.${planB}`;
}

const match = (cands: Candidate[], o: StoredOption) =>
  cands.find((c) => c.location.id === o.location.id && (c.route?.id ?? null) === (o.route?.id ?? null) && c.activity === o.activity);

export async function rescorePlan(id: string): Promise<PlanRecord | null> {
  const rec = getPlan(id);
  const act = rec?.plan.activities.find((a) => a.activity === rec.activity);
  if (!rec || !act?.best) return null;
  const request = { ...rec.plan.request, activities: [act.activity] };
  const cands = await loadCandidates(request, rec.plan.start, rec.plan.maxDriveMinutes);
  const primaryC = match(cands, act.best);
  const primary = primaryC ? scoreOption(primaryC, rec.tripDate, request) : null;
  if (!primary || !primaryC) return null; // trip date outside the forecast window, or data changed
  const backupC = act.backup.option ? match(cands, act.backup.option) : undefined;
  const backup = backupC && act.backup.option ? scoreOption(backupC, act.backup.option.date, request) : null;

  const options = cands
    .map((c) => scoreOption(c, rec.tripDate, request))
    .filter((o): o is NonNullable<typeof o> => o !== null)
    .sort((a, b) => b.result.score - a.result.score)
    .filter((o, i, arr) => arr.findIndex((x) => x.candidate.location.id === o.candidate.location.id) === i)
    .slice(0, 5)
    .map(slimOption);

  const now = slimOption(primary);
  const b = backup ? slimOption(backup) : null;
  const last = rec.history.at(-1);
  const note = changeNote(last?.score ?? act.best.result.score, last?.factors ?? act.best.result.factors, now, b);

  const updated: StoredActivity = { ...act, best: now, backup: { ...act.backup, option: b ?? act.backup.option }, options };
  const facts = summaryFacts(updated);
  if (facts) updated.summary = templateSummary(facts);

  const reconsider = now.result.score < RECONSIDER_BELOW || (b !== null && b.result.score > now.result.score);
  const stamp = new Date().toISOString();
  const point: HistoryPoint = { scoredAt: stamp, score: now.result.score, backupScore: b?.result.score ?? null, changeNote: note, factors: now.result.factors };
  const next: PlanRecord = {
    ...rec,
    status: rec.status === "draft" ? "draft" : reconsider ? "reconsider" : "saved",
    currentScore: now.result.score,
    lastScoredAt: stamp,
    plan: { ...rec.plan, forecastFetchedAt: primaryC.forecastFetchedAt, activities: rec.plan.activities.map((a) => (a.activity === act.activity ? updated : a)) },
    history: rec.status === "draft" ? rec.history : [...rec.history, point].slice(-60),
  };
  putPlan(next);
  logEvent("rescore_viewed", { id });
  return next;
}

/** Re-score saved plans not scored in the last few hours; mark past trips completed. */
export async function rescoreDue(force = false): Promise<number> {
  const today = localParts(new Date()).date;
  let n = 0;
  for (const p of listPlans()) {
    if (p.status !== "saved" && p.status !== "reconsider") continue;
    if (p.tripDate < today) {
      putPlan({ ...p, status: "completed" });
      continue;
    }
    const age = p.lastScoredAt ? (Date.now() - new Date(p.lastScoredAt).getTime()) / 3_600_000 : Infinity;
    if (!force && age < RESCORE_AFTER_HOURS) continue;
    try {
      if (await rescorePlan(p.id)) n++;
    } catch {
      /* offline or API hiccup: try again next time */
    }
  }
  return n;
}
