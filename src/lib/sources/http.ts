// Shared fetch helper for the source adapters: timeout, JSON, Zod validation, clear errors.
import type { z } from "zod";
import { FETCH_TIMEOUT_MS } from "../config";

export class SourceError extends Error {
  constructor(
    public source: string,
    message: string,
  ) {
    super(`[${source}] ${message}`);
  }
}

export async function fetchJson<T extends z.ZodTypeAny>(
  source: string,
  url: string,
  schema: T,
  init: RequestInit = {},
): Promise<z.infer<T>> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  } catch (err) {
    throw new SourceError(source, `request failed: ${err instanceof Error ? err.message : String(err)}`);
  }
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new SourceError(source, `HTTP ${res.status} ${res.statusText} ${body.slice(0, 200)}`);
  }
  const json: unknown = await res.json();
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    throw new SourceError(source, `unexpected response shape: ${parsed.error.issues.slice(0, 3).map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`);
  }
  return parsed.data;
}
