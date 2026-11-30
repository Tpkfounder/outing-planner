// Flow A (spec section 2): chat text or form → parse → (maybe one follow-up question) →
// candidates → engine → summaries → stored draft plan.
import { localParts } from "../conditions/normalize";
import { db, schema } from "../db/client";
import { tripRequestSchema, type TripRequest } from "../engine/types";
import { parseIntent } from "../llm/parseIntent";
import { summarize } from "../llm/summarize";
import { getHome, runPlan } from "../planService";
import { summaryFacts, toStoredPlan, type StoredPlan } from "./stored";

export type CreatePlanInput = { text: string } | { request: TripRequest };
export type CreatePlanResult =
  | { kind: "question"; question: string; field: string; request: TripRequest }
  | { kind: "plan"; id: number; plan: StoredPlan };

/** Required fields (spec Flow A step 3): a date. The start defaults to the user's home. */
function followUp(r: TripRequest): { question: string; field: string } | null {
  if (!r.date) return { field: "date", question: "Which day are you thinking of? (for example today, Saturday, or this weekend)" };
  return null;
}

export async function logEvent(name: string, userId: number | null, props: Record<string, unknown> = {}) {
  await db.insert(schema.events).values({ name, userId, propsJson: props });
}

export async function createPlan(input: CreatePlanInput): Promise<CreatePlanResult> {
  const home = await getHome();
  const today = localParts(new Date()).date;

  let request: TripRequest;
  let parseSource: StoredPlan["parseSource"];
  let parseNote: string | null = null;
  const rawText = "text" in input ? input.text : null;
  if ("text" in input) {
    const parsed = await parseIntent(input.text, today, home.label);
    request = parsed.request;
    parseSource = parsed.source;
    parseNote = parsed.note ?? null;
  } else {
    request = tripRequestSchema.parse(input.request);
    parseSource = "form";
  }

  const q = followUp(request);
  if (q) return { kind: "question", ...q, request };

  const run = await runPlan(request);
  const stored = toStoredPlan(run, { rawText, parseSource, parseNote });
  if (request.start && (request.start.lat === undefined || request.start.lon === undefined)) {
    stored.parseNote = [stored.parseNote, `Starting points other than home aren't supported yet; planned from ${run.start.label}.`].filter(Boolean).join(" ");
  }

  // Summaries (spec 8.3), in parallel.
  await Promise.all(
    stored.activities.map(async (a) => {
      const facts = summaryFacts(a);
      if (!facts) return;
      const s = await summarize(facts);
      a.summary = s.text;
      a.summarySource = s.source;
    }),
  );

  const [user] = await db.select({ id: schema.users.id }).from(schema.users).limit(1);
  if (!user) throw new Error("No user found. Run `npm run db:seed` first.");
  const [tr] = await db
    .insert(schema.tripRequests)
    .values({ userId: user.id, rawText: rawText ?? "(form)", parsedJson: request })
    .returning({ id: schema.tripRequests.id });

  const lead = stored.activities.find((a) => a.activity === stored.winner) ?? stored.activities.find((a) => a.best);
  if (!lead?.best) throw new Error("No places found within your drive limit. Try a longer drive or another activity.");
  const [row] = await db
    .insert(schema.plans)
    .values({
      userId: user.id,
      tripRequestId: tr.id,
      tripDate: lead.best.date,
      activity: lead.activity,
      primaryLocationId: lead.best.location.id,
      backupLocationId: lead.backup.option?.location.id ?? null,
      backupType: lead.backup.type === "none" ? null : lead.backup.type,
      currentScore: lead.best.result.score,
      status: "draft",
      timingJson: lead.best.timing,
      gearJson: lead.gear,
      summaryText: lead.summary,
      resultJson: stored,
    })
    .returning({ id: schema.plans.id });

  await logEvent("plan_created", user.id, { planId: row.id, activities: request.activities, parseSource });
  return { kind: "plan", id: row.id, plan: stored };
}
