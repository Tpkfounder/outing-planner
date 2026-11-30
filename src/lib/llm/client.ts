// Anthropic client for the two LLM jobs (spec section 8): parsing requests and writing summaries.
// The model comes from ANTHROPIC_MODEL. When no credentials are configured, llmEnabled() is false
// and callers use the rule-based parser and template summary instead.
import Anthropic from "@anthropic-ai/sdk";

/** Default when ANTHROPIC_MODEL is unset. Set ANTHROPIC_MODEL=claude-haiku-5-5 for a cheaper model. */
export const DEFAULT_MODEL = "claude-opus-5-5";

export const llmModel = () => process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;

export const llmEnabled = () => Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);

let client: Anthropic | null = null;
export function getClient(): Anthropic {
  client ??= new Anthropic({ timeout: 30_000, maxRetries: 1 });
  return client;
}

/**
 * Request options shared by both calls: low effort (short, simple tasks) and the server-side
 * refusal fallback, so a safety decline on the primary model is retried on another model
 * instead of failing the request.
 */
export function sharedParams() {
  return {
    betas: ["server-side-fallback-2026-07-01"] as Anthropic.Beta.AnthropicBeta[],
    fallbacks: "default" as const,
    output_config: { effort: "low" as const },
  };
}
