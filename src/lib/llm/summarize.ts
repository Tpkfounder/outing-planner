// Plan summary (spec 8.3). The LLM gets only computed facts and may not add numbers; every
// number in its answer must appear in the facts, or we use the template summary instead.
import { getClient, llmEnabled, llmModel, sharedParams } from "./client";
import { SUMMARY_SYSTEM_PROMPT } from "./prompts";

/** The facts the summary may use. Built by the planner from engine output only. */
export type SummaryFacts = {
  activity: string;
  place: string;
  route: string | null;
  day: string;
  score: number;
  label: string;
  biggestReason: string;
  hardStop: string | null;
  leaveBy: string;
  homeBy: string;
  turnaroundBy: string | null;
  backup: { place: string; score: number; when: string } | null;
  backupNote: string | null;
};

/** All numbers in a string ("2.5", "17", "4:30" → 4, 30). */
export function numbersIn(s: string): string[] {
  return (s.match(/\d+(?:\.\d+)?/g) ?? []).map((n) => String(Number(n)));
}

/** True if every number in `summary` appears somewhere in the facts JSON (spec 8.1 test). */
export function numbersAreGrounded(summary: string, facts: SummaryFacts): boolean {
  const allowed = new Set(numbersIn(JSON.stringify(facts)));
  return numbersIn(summary).every((n) => allowed.has(n));
}

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** Deterministic summary from the same facts. Always grounded. */
export function templateSummary(f: SummaryFacts): string {
  const what = f.route ? `${f.place} (${f.route})` : f.place;
  if (f.hardStop) {
    return `${what} is a no-go for ${f.day} (${f.score}): ${lowerFirst(f.hardStop)}.${f.backup ? ` Better option: ${f.backup.place} (${f.backup.score}).` : " Consider another day."}`;
  }
  const label = f.label === "NO-GO" ? "a no-go" : f.label.toLowerCase();
  const parts = [`${what} looks ${label} for ${f.day} (${f.score}).`, `Biggest factor: ${lowerFirst(f.biggestReason)}.`];
  parts.push(`Leave by ${f.leaveBy}${f.turnaroundBy ? `, turn around by ${f.turnaroundBy}` : ""}, home by ${f.homeBy}.`);
  if (f.backup) parts.push(`Backup: ${f.backup.place} (${f.backup.score}), ${f.backup.when}.`);
  else if (f.backupNote) parts.push(f.backupNote);
  return parts.slice(0, 4).join(" ");
}

export async function summarize(facts: SummaryFacts): Promise<{ text: string; source: "llm" | "template" }> {
  if (!llmEnabled()) return { text: templateSummary(facts), source: "template" };
  try {
    const res = await getClient().beta.messages.create({
      ...sharedParams(),
      model: llmModel(),
      max_tokens: 1000,
      system: SUMMARY_SYSTEM_PROMPT,
      messages: [{ role: "user", content: `JSON: ${JSON.stringify(facts)}` }],
    });
    if (res.stop_reason === "refusal") return { text: templateSummary(facts), source: "template" };
    const text = res.content
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join(" ")
      .trim();
    if (!text || !numbersAreGrounded(text, facts) || /\bsafe\b/i.test(text)) return { text: templateSummary(facts), source: "template" };
    return { text, source: "llm" };
  } catch {
    return { text: templateSummary(facts), source: "template" };
  }
}
