// Save a plan, and swap to the backup (spec Flow A step 11, Flow B).
import { eq, inArray } from "drizzle-orm";
import type { ActivityKey } from "../activities";
import { db, schema } from "../db/client";
import { can } from "../features";
import { summarize } from "../llm/summarize";
import { logEvent } from "./create";
import { summaryFacts, type StoredPlan } from "./stored";

async function userAndPlan(id: number) {
  const [row] = await db.select().from(schema.plans).where(eq(schema.plans.id, id)).limit(1);
  if (!row?.resultJson) throw new Error("Plan not found");
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, row.userId)).limit(1);
  return { row, user, plan: row.resultJson as StoredPlan };
}

/** Save the plan for the activity the user is looking at. Records the first history point. */
export async function savePlan(id: number, activity: ActivityKey) {
  const { row, user, plan } = await userAndPlan(id);
  const a = plan.activities.find((x) => x.activity === activity);
  if (!a?.best) throw new Error("Nothing to save for that activity");
  const savedCount = (await db.select({ id: schema.plans.id }).from(schema.plans).where(inArray(schema.plans.status, ["saved", "reconsider"]))).length;
  if (row.status === "draft" && !can(user, "save_trip", { savedTrips: savedCount })) throw new Error("Free plan: one saved trip at a time.");

  await db
    .update(schema.plans)
    .set({
      status: "saved",
      activity,
      tripDate: a.best.date,
      primaryLocationId: a.best.location.id,
      backupLocationId: a.backup.option?.location.id ?? null,
      backupType: a.backup.type === "none" ? null : a.backup.type,
      currentScore: a.best.result.score,
      timingJson: a.best.timing,
      gearJson: a.gear,
      summaryText: a.summary,
    })
    .where(eq(schema.plans.id, id));
  const existing = await db.select({ id: schema.planScoreHistory.id }).from(schema.planScoreHistory).where(eq(schema.planScoreHistory.planId, id));
  if (existing.length === 0) {
    await db.insert(schema.planScoreHistory).values({
      planId: id,
      scoredAt: new Date().toISOString(),
      score: a.best.result.score,
      backupScore: a.backup.option?.result.score ?? null,
      factorsJson: a.best.result.factors,
      changeNote: "Saved.",
    });
  }
  await logEvent("plan_saved", row.userId, { planId: id, activity });
}

/** Make the backup the main plan (and the old main plan the backup). */
export async function swapToBackup(id: number, activity: ActivityKey) {
  const { row, plan } = await userAndPlan(id);
  const a = plan.activities.find((x) => x.activity === activity);
  if (!a?.best || !a.backup.option) throw new Error("No backup to swap to");
  const oldBest = a.best;
  a.best = a.backup.option;
  a.backup = {
    type: oldBest.date === a.best.date ? "alt_location" : "alt_day",
    option: oldBest,
    reason: oldBest.date === a.best.date ? "Your original pick" : "Your original day",
  };
  const facts = summaryFacts(a);
  if (facts) a.summary = (await summarize(facts)).text;

  const isActive = row.activity === activity;
  await db
    .update(schema.plans)
    .set({
      resultJson: plan,
      ...(isActive
        ? {
            tripDate: a.best.date,
            primaryLocationId: a.best.location.id,
            backupLocationId: oldBest.location.id,
            currentScore: a.best.result.score,
            timingJson: a.best.timing,
            summaryText: a.summary,
            status: row.status === "reconsider" ? "saved" : row.status,
          }
        : {}),
    })
    .where(eq(schema.plans.id, id));
  await logEvent("backup_swapped", row.userId, { planId: id, activity });
}

export async function cancelPlan(id: number) {
  await db.update(schema.plans).set({ status: "cancelled" }).where(eq(schema.plans.id, id));
}
