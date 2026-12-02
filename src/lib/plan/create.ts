// Flow A (spec section 2), in the browser: text or form → parse → (one follow-up question) →
// candidates → engine → summaries → draft plan on this device.
import { localParts } from "../conditions/normalize";
import { tripRequestSchema, type TripRequest } from "../engine/types";
import { parseWithRules } from "../llm/rulesParser";
import { templateSummary } from "../llm/summarize";
import { runPlan } from "../planService";
import { logEvent, newId, putPlan } from "./store";
import { summaryFacts, toStoredPlan } from "./stored";

export type CreatePlanInput = { text: string } | { request: TripRequest };
export type CreatePlanResult = { kind: "question"; question: string; field: string } | { kind: "plan"; id: string };

export async function createPlan(input: CreatePlanInput): Promise<CreatePlanResult> {
  const today = localParts(new Date()).date;
  const rawText = "text" in input ? input.text : null;
  const request = "text" in input ? parseWithRules(input.text, today) : tripRequestSchema.parse(input.request);

  // Required field (Flow A step 3): a date. The start defaults to home.
  if (!request.date) return { kind: "question", field: "date", question: "Which day are you thinking of? (for example today, Saturday, or this weekend)" };

  const run = await runPlan(request);
  const stored = toStoredPlan(run, { rawText, parseSource: "text" in input ? "rules" : "form", parseNote: null });
  for (const a of stored.activities) {
    const facts = summaryFacts(a);
    if (facts) {
      a.summary = templateSummary(facts);
      a.summarySource = "template";
    }
  }

  const lead = stored.activities.find((a) => a.activity === stored.winner) ?? stored.activities.find((a) => a.best);
  if (!lead?.best) throw new Error("No places found within your drive limit. Try a longer drive or another activity.");
  const id = newId();
  const now = new Date().toISOString();
  putPlan({
    id,
    status: "draft",
    activity: lead.activity,
    tripDate: lead.best.date,
    locationName: lead.best.location.name,
    currentScore: lead.best.result.score,
    createdAt: now,
    updatedAt: now,
    lastScoredAt: now,
    plan: stored,
    history: [],
  });
  logEvent("plan_created", { activities: request.activities });
  return { kind: "plan", id };
}
