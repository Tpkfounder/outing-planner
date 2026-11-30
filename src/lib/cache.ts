// Read-through cache backed by the conditions_cache table (spec section 5).
// Every adapter goes through cached() so repeated requests don't hit the APIs.
import { eq } from "drizzle-orm";
import { db, schema } from "./db/client";

/** Build a cache key: source + lat/lon rounded to 2 decimals + an extra part (date, elevation…). */
export function cacheKey(source: string, lat: number, lon: number, extra = ""): string {
  return `${source}:${lat.toFixed(2)},${lon.toFixed(2)}${extra ? `:${extra}` : ""}`;
}

export type Cached<T> = { data: T; fetchedAt: string; fromCache: boolean };

/**
 * Return the cached value for `key` if it hasn't expired; otherwise call `fetcher`,
 * store the result for `ttlMs`, and return it.
 */
export async function cached<T>(key: string, source: string, ttlMs: number, fetcher: () => Promise<T>): Promise<Cached<T>> {
  const now = new Date();
  const [hit] = await db.select().from(schema.conditionsCache).where(eq(schema.conditionsCache.key, key)).limit(1);
  if (hit && new Date(hit.expiresAt) > now) {
    return { data: hit.payloadJson as T, fetchedAt: hit.fetchedAt, fromCache: true };
  }

  const data = await fetcher();
  const fetchedAt = now.toISOString();
  const row = { key, source, payloadJson: data, fetchedAt, expiresAt: new Date(now.getTime() + ttlMs).toISOString() };
  await db
    .insert(schema.conditionsCache)
    .values(row)
    .onConflictDoUpdate({ target: schema.conditionsCache.key, set: row });
  return { data, fetchedAt, fromCache: false };
}

/** Delete expired rows. Safe to call any time. */
export async function pruneCache(): Promise<void> {
  const rows = await db.select({ key: schema.conditionsCache.key, expiresAt: schema.conditionsCache.expiresAt }).from(schema.conditionsCache);
  const now = new Date();
  for (const r of rows) if (new Date(r.expiresAt) <= now) await db.delete(schema.conditionsCache).where(eq(schema.conditionsCache.key, r.key));
}
