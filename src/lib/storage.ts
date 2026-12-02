// Tiny JSON store: the browser's localStorage, or an in-memory map in scripts and tests.
// Replaces the database (spec 3a): everything personal stays on the device.

const memory = new Map<string, string>();

/** The browser's localStorage, or null in Node (which has its own, file-backed one we ignore). */
const browserStorage = (): Storage | null => (typeof window !== "undefined" && window.localStorage ? window.localStorage : null);

function backend(): Pick<Storage, "getItem" | "setItem" | "removeItem"> {
  const ls = browserStorage();
  if (ls) return ls;
  return {
    getItem: (k) => memory.get(k) ?? null,
    setItem: (k, v) => void memory.set(k, v),
    removeItem: (k) => void memory.delete(k),
  };
}

export function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = backend().getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown): void {
  try {
    backend().setItem(key, JSON.stringify(value));
  } catch {
    // Storage full (weather cache): drop cached weather and try once more.
    clearPrefix("op:wx:");
    try {
      backend().setItem(key, JSON.stringify(value));
    } catch {
      /* give up quietly; the app still works without caching */
    }
  }
}

export function removeKey(key: string): void {
  backend().removeItem(key);
}

export function clearPrefix(prefix: string): void {
  const ls = browserStorage();
  if (ls) {
    for (let i = ls.length - 1; i >= 0; i--) {
      const k = ls.key(i);
      if (k?.startsWith(prefix)) ls.removeItem(k);
    }
  } else {
    for (const k of [...memory.keys()]) if (k.startsWith(prefix)) memory.delete(k);
  }
}

/** Value with an expiry; returns null when missing or expired. */
export function readCached<T>(key: string): { data: T; fetchedAt: string } | null {
  const hit = readJson<{ data: T; fetchedAt: string; expiresAt: number } | null>(key, null);
  if (!hit || hit.expiresAt < Date.now()) return null;
  return { data: hit.data, fetchedAt: hit.fetchedAt };
}

export function writeCached(key: string, data: unknown, ttlMs: number): string {
  const fetchedAt = new Date().toISOString();
  writeJson(key, { data, fetchedAt, expiresAt: Date.now() + ttlMs });
  return fetchedAt;
}
