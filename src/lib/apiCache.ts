// Shared in-memory TTL cache for layer API routes
type CacheEntry<T> = { expiresAt: number; value: T; storedAt: string };

const store = new Map<string, CacheEntry<unknown>>();

export function getCached<T>(key: string): T | null {
  const entry = store.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    store.delete(key);
    return null;
  }
  return entry.value as T;
}

export function setCached<T>(key: string, value: T, ttlMs: number) {
  store.set(key, { value, expiresAt: Date.now() + ttlMs, storedAt: new Date().toISOString() });
}

export function deleteCached(key: string) {
  store.delete(key);
}

export async function cachedFetchJson<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
): Promise<{ data: T; cached: boolean; fetchedAt: string }> {
  const entry = store.get(key);
  if (entry && Date.now() <= entry.expiresAt) {
    return { data: entry.value as T, cached: true, fetchedAt: entry.storedAt };
  }
  if (entry) store.delete(key);
  const data = await loader();
  const storedAt = new Date().toISOString();
  store.set(key, { value: data, expiresAt: Date.now() + ttlMs, storedAt });
  return { data, cached: false, fetchedAt: storedAt };
}
