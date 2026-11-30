// Chat text → TripRequest (spec 8). LLM with structured output, validated by Zod; retry once,
// then fall back to the rule-based parser. Without credentials, uses the rule-based parser.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { tripRequestSchema, type TripRequest } from "../engine/types";
import { getClient, llmEnabled, llmModel, sharedParams } from "./client";
import { intentSystemPrompt } from "./prompts";
import { parseWithRules } from "./rulesParser";

/** What the model fills in. Looser than tripRequestSchema (no regex); validated strictly after. */
const llmSchema = z.object({
  activities: z.array(z.enum(["ski", "hike", "ride"])),
  date: z.string().nullable(),
  dateFlex: z.enum(["exact", "weekend", "any_day_this_week"]),
  start: z.object({ label: z.string() }).nullable(),
  maxDriveMinutes: z.number().nullable(),
  mustBeBackBy: z.string().nullable(),
  earliestDeparture: z.string().nullable(),
  difficulty: z.enum(["easy", "moderate", "hard", "any"]),
  groupNotes: z.array(z.string()),
  passes: z.array(z.string()),
  preferences: z.array(z.string()),
  missingFields: z.array(z.string()),
});

export type ParseOutcome = { request: TripRequest; source: "llm" | "rules"; note?: string };

async function askModel(text: string, today: string, homeLabel: string): Promise<TripRequest> {
  const weekday = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long" }).format(new Date(`${today}T12:00:00Z`));
  const res = await getClient().beta.messages.parse({
    ...sharedParams(),
    model: llmModel(),
    max_tokens: 2000,
    system: intentSystemPrompt(today, weekday, homeLabel),
    messages: [{ role: "user", content: text }],
    output_config: { ...sharedParams().output_config, format: betaZodOutputFormat(llmSchema) },
  });
  if (res.stop_reason === "refusal") throw new Error("model declined the request");
  const raw = res.parsed_output;
  if (!raw) throw new Error("no structured output");
  // Strict validation of the final shape (dates, HH:MM, positive integers).
  return tripRequestSchema.parse({ ...raw, maxDriveMinutes: raw.maxDriveMinutes === null ? null : Math.round(raw.maxDriveMinutes) });
}

export async function parseIntent(text: string, today: string, homeLabel: string): Promise<ParseOutcome> {
  if (!llmEnabled()) return { request: parseWithRules(text, today), source: "rules" };
  let lastError = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return { request: await askModel(text, today, homeLabel), source: "llm" };
    } catch (err) {
      lastError =
        err instanceof Anthropic.AuthenticationError
          ? "invalid Anthropic API key"
          : err instanceof Anthropic.RateLimitError
            ? "rate limited"
            : err instanceof Error
              ? err.message
              : String(err);
      if (err instanceof Anthropic.AuthenticationError) break; // retrying won't help
    }
  }
  return { request: parseWithRules(text, today), source: "rules", note: `LLM parse failed (${lastError}); used the simple parser.` };
}
