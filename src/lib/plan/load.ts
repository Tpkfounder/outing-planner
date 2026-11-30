// Read plans from the database.
import { desc, eq } from "drizzle-orm";
import { db, schema } from "../db/client";
import type { StoredPlan } from "./stored";

export async function loadPlan(id: number) {
  const [row] = await db.select().from(schema.plans).where(eq(schema.plans.id, id)).limit(1);
  if (!row?.resultJson) return null;
  return { row, plan: row.resultJson as StoredPlan };
}

export async function listPlans(opts: { saved?: boolean; limit?: number } = {}) {
  const rows = await db.select().from(schema.plans).orderBy(desc(schema.plans.createdAt)).limit(opts.limit ?? 20);
  const filtered = opts.saved === undefined ? rows : rows.filter((r) => (opts.saved ? r.status !== "draft" : r.status === "draft"));
  const locs = await db.select({ id: schema.locations.id, name: schema.locations.name }).from(schema.locations);
  const name = new Map(locs.map((l) => [l.id, l.name]));
  return filtered.map((r) => ({ ...r, locationName: name.get(r.primaryLocationId) ?? "Unknown" }));
}
