// Plans on this device (spec 3a: replaces the plans / plan_score_history / events tables).
import type { ActivityKey } from "../activities";
import type { Factor } from "../engine/types";
import { readJson, writeJson } from "../storage";
import type { StoredPlan } from "./stored";

export type PlanStatus = "draft" | "saved" | "reconsider" | "completed" | "cancelled";

export type HistoryPoint = { scoredAt: string; score: number; backupScore: number | null; changeNote: string | null; factors: Factor[] };

export type PlanRecord = {
  id: string;
  status: PlanStatus;
  /** The activity the user saved (or the winner, for drafts). */
  activity: ActivityKey;
  tripDate: string;
  locationName: string;
  currentScore: number | null;
  createdAt: string;
  updatedAt: string;
  lastScoredAt: string | null;
  plan: StoredPlan;
  history: HistoryPoint[];
};

const KEY = "op:plans";
const MAX_DRAFTS = 15;

export const listPlans = (): PlanRecord[] => readJson<PlanRecord[]>(KEY, []);

export const getPlan = (id: string): PlanRecord | null => listPlans().find((p) => p.id === id) ?? null;

export function putPlan(rec: PlanRecord): void {
  const all = listPlans().filter((p) => p.id !== rec.id);
  all.unshift({ ...rec, updatedAt: new Date().toISOString() });
  // Keep storage small: only the newest drafts.
  let drafts = 0;
  writeJson(
    KEY,
    all.filter((p) => p.status !== "draft" || ++drafts <= MAX_DRAFTS),
  );
}

export function newId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

/** Anonymous usage events (spec section 11), kept on the device. */
export function logEvent(name: string, props: Record<string, unknown> = {}): void {
  const events = readJson<{ name: string; at: string; props: Record<string, unknown> }[]>("op:events", []);
  events.push({ name, at: new Date().toISOString(), props });
  writeJson("op:events", events.slice(-200));
}
