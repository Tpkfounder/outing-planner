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
export type CreatePlanResult = { kind: "plan"; id: string };

export async function createPlan(input: CreatePlanInput): Promise<CreatePlanResult> {
  const today = localParts(new Date()).date;
  const rawText = "text" in input ? input.text : null;
  const request = "text" in input ? parseWithRules(input.text, today) : tripRequestSchema.parse(input.request);
  const notes: string[] = [];

  // No day given: plan the best day in the coming week instead of asking (owner feedback
  // 2026-12-02: the follow-up question looked like the search box did nothing).
  if (!request.date) {
    request.date = today;
    request.dateFlex = "any_day_this_week";
    notes.push("No day given, so this shows the best day in the next week.");
  }
  if (request.places.length > 0) notes.push(`Showing only ${request.places.length === 1 ? "the place" : "the places"} you named.`);

  const run = await runPlan(request);
  const stored = toStoredPlan(run, { rawText, parseSource: "text" in input ? "rules" : "form", parseNote: notes.join(" ") || null });
  for (const a of stored.activities) {
    const facts = summaryFacts(a);
    if (facts) {
      a.summary = templateSummary(facts);
      a.summarySource = "template";
    }
  }

  const lead = stored.activities.find((a) => a.activity === stored.winner) ?? stored.activities.find((a) => a.best);
  if (!lead?.best) {
    throw new Error(
      request.places.length > 0
        ? "Couldn't get a forecast for that place. Check your connection and try again."
        : "No places found within your drive limit. Try a longer drive, another activity, or a place name.",
    );
  }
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
