// Flow B (spec section 2): re-score saved plans, record history, flag "Reconsider".
import { and, asc, eq, inArray } from "drizzle-orm";
import { localParts } from "../conditions/normalize";
import { db, schema } from "../db/client";
import { scoreOption } from "../engine/planner";
import type { Candidate, Factor } from "../engine/types";
import { summarize } from "../llm/summarize";
import { getHome, loadCandidates } from "../planService";
import { slimOption, summaryFacts, type StoredActivity, type StoredOption, type StoredPlan } from "./stored";

/** Score below which a saved plan is flagged "Reconsider" (spec Flow B). */
export const RECONSIDER_BELOW = 50;

export type HistoryPoint = { scoredAt: string; score: number; backupScore: number | null; changeNote: string | null };

export async function getHistory(planId: number): Promise<HistoryPoint[]> {
  const rows = await db
    .select()
    .from(schema.planScoreHistory)
    .where(eq(schema.planScoreHistory.planId, planId))
    .orderBy(asc(schema.planScoreHistory.scoredAt));
  return rows.map((r) => ({ scoredAt: r.scoredAt, score: r.score, backupScore: r.backupScore, changeNote: r.changeNote }));
}

/** "82 → 64: rain moving in (Rain / freezing rain 100 → 30)". Deterministic, from factor deltas. */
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
  const plan = delta < 0 && backup && backup.result.score > now.result.score ? ` Plan B: ${backup.location.name} (${backup.result.score}).` : "";
  return `${prevScore} → ${now.result.score}: ${why}.${plan}`;
}

/** Find the candidate matching a stored option (same location and route). */
function match(cands: Candidate[], o: StoredOption): Candidate | undefined {
  return cands.find((c) => c.location.id === o.location.id && (c.route?.id ?? null) === (o.route?.id ?? null) && c.activity === o.activity);
}

export async function rescorePlan(planId: number): Promise<{ score: number; status: string; note: string | null } | null> {
  const [row] = await db.select().from(schema.plans).where(eq(schema.plans.id, planId)).limit(1);
  if (!row?.resultJson) return null;
  const plan = row.resultJson as StoredPlan;
  const act = plan.activities.find((a) => a.activity === row.activity);
  if (!act?.best) return null;

  const home = await getHome();
  const request = { ...plan.request, activities: [act.activity] };
  const cands = await loadCandidates(request, plan.start ?? home, plan.maxDriveMinutes);
  const primaryC = match(cands, act.best);
  if (!primaryC) return null; // location no longer in range (e.g. data changed)
  const primary = scoreOption(primaryC, row.tripDate, request);
  if (!primary) return null; // trip date fell out of the forecast window
  const backupC = act.backup.option ? match(cands, act.backup.option) : undefined;
  const backup = backupC && act.backup.option ? scoreOption(backupC, act.backup.option.date, request) : null;

  // Fresh "other options" for the same day.
  const options = cands
    .map((c) => scoreOption(c, row.tripDate, request))
    .filter((o): o is NonNullable<typeof o> => o !== null)
    .sort((a, b) => b.result.score - a.result.score)
    .filter((o, i, arr) => arr.findIndex((x) => x.candidate.location.id === o.candidate.location.id) === i)
    .slice(0, 5)
    .map(slimOption);

  const history = await db
    .select()
    .from(schema.planScoreHistory)
    .where(eq(schema.planScoreHistory.planId, planId))
    .orderBy(asc(schema.planScoreHistory.scoredAt));
  const last = history.at(-1);
  const now = slimOption(primary);
  const b = backup ? slimOption(backup) : null;
  const note = changeNote(last?.score ?? act.best.result.score, (last?.factorsJson as Factor[] | undefined) ?? act.best.result.factors, now, b);

  const updated: StoredActivity = {
    ...act,
    best: now,
    backup: { ...act.backup, option: b ?? act.backup.option },
    options,
  };
  const facts = summaryFacts(updated);
  if (facts) {
    const s = await summarize(facts);
    updated.summary = s.text;
    updated.summarySource = s.source;
  }
  const newPlan: StoredPlan = {
    ...plan,
    forecastFetchedAt: primaryC.forecastFetchedAt,
    activities: plan.activities.map((a) => (a.activity === act.activity ? updated : a)),
  };

  const reconsider = now.result.score < RECONSIDER_BELOW || (b !== null && b.result.score > now.result.score);
  const status = row.status === "draft" ? "draft" : reconsider ? "reconsider" : "saved";
  await db
    .update(schema.plans)
    .set({ currentScore: now.result.score, status, resultJson: newPlan, summaryText: updated.summary, timingJson: now.timing })
    .where(eq(schema.plans.id, planId));
  await db.insert(schema.planScoreHistory).values({
    planId,
    scoredAt: new Date().toISOString(),
    score: now.result.score,
    backupScore: b?.result.score ?? null,
    factorsJson: now.result.factors,
    changeNote: note,
  });
  return { score: now.result.score, status, note };
}

/** Re-score every saved plan with a future (or today's) trip date; complete past ones. */
export async function rescoreAll(): Promise<{ id: number; result: Awaited<ReturnType<typeof rescorePlan>> | "completed" | "error"; error?: string }[]> {
  const today = localParts(new Date()).date;
  const rows = await db.select().from(schema.plans).where(inArray(schema.plans.status, ["saved", "reconsider"]));
  const out: Awaited<ReturnType<typeof rescoreAll>> = [];
  for (const r of rows) {
    if (r.tripDate < today) {
      await db.update(schema.plans).set({ status: "completed" }).where(and(eq(schema.plans.id, r.id)));
      out.push({ id: r.id, result: "completed" });
      continue;
    }
    try {
      out.push({ id: r.id, result: await rescorePlan(r.id) });
    } catch (err) {
      out.push({ id: r.id, result: "error", error: err instanceof Error ? err.message : String(err) });
    }
  }
  return out;
}
