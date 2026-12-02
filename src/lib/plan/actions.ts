// Save, swap to backup, cancel (spec Flow A step 11 and Flow B), on this device.
import type { ActivityKey } from "../activities";
import { templateSummary } from "../llm/summarize";
import { getPlan, logEvent, putPlan, type PlanRecord } from "./store";
import { summaryFacts } from "./stored";

function mustGet(id: string): PlanRecord {
  const rec = getPlan(id);
  if (!rec) throw new Error("Plan not found on this device");
  return rec;
}

/** Save the plan for the activity being shown; records the first history point. */
export function savePlan(id: string, activity: ActivityKey): void {
  const rec = mustGet(id);
  const a = rec.plan.activities.find((x) => x.activity === activity);
  if (!a?.best) throw new Error("Nothing to save for that activity");
  const now = new Date().toISOString();
  putPlan({
    ...rec,
    status: "saved",
    activity,
    tripDate: a.best.date,
    locationName: a.best.location.name,
    currentScore: a.best.result.score,
    lastScoredAt: now,
    history: rec.history.length
      ? rec.history
      : [{ scoredAt: now, score: a.best.result.score, backupScore: a.backup.option?.result.score ?? null, changeNote: "Saved.", factors: a.best.result.factors }],
  });
  logEvent("plan_saved", { activity });
}

/** Make the backup the main plan (and the old main plan the backup). */
export function swapToBackup(id: string, activity: ActivityKey): void {
  const rec = mustGet(id);
  const a = rec.plan.activities.find((x) => x.activity === activity);
  if (!a?.best || !a.backup.option) throw new Error("No backup to swap to");
  const old = a.best;
  a.best = a.backup.option;
  a.backup = { type: old.date === a.best.date ? "alt_location" : "alt_day", option: old, reason: old.date === a.best.date ? "Your original pick" : "Your original day" };
  const facts = summaryFacts(a);
  if (facts) a.summary = templateSummary(facts);
  const isActive = rec.activity === activity;
  putPlan({
    ...rec,
    ...(isActive
      ? { tripDate: a.best.date, locationName: a.best.location.name, currentScore: a.best.result.score, status: rec.status === "reconsider" ? "saved" : rec.status }
      : {}),
  });
  logEvent("backup_swapped", { activity });
}

export function cancelPlan(id: string): void {
  putPlan({ ...mustGet(id), status: "cancelled" });
}
