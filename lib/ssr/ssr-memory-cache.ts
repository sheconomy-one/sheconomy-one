import { readSharedSsrCache, writeSharedSsrCache } from '~/lib/ssr/shared-ssr-cache'

/** Keep SSR HTML caches warm across idle gaps; serve stale while a refresh runs. */
export const SSR_MEMORY_CACHE_TTL_MS = 10 * 60_000

export type SsrMemoryCacheEntry<T> = {
  at: number
  result: T
}

export function readSsrMemoryCache<T>(
  entry: SsrMemoryCacheEntry<T> | undefined,
  isValid: (result: T) => boolean,
): { result: T; stale: boolean } | null {
  if (!entry || !isValid(entry.result)) return null
  return {
    result: entry.result,
    stale: Date.now() - entry.at >= SSR_MEMORY_CACHE_TTL_MS,
  }
}

/** When `sharedKey` is set the entry is also written to the shared Redis cache. */
export function writeSsrMemoryCache<T>(result: T, sharedKey?: string): SsrMemoryCacheEntry<T> {
  const entry = { at: Date.now(), result }
  if (sharedKey) writeSharedSsrCache(sharedKey, entry)
  return entry
}

/**
 * Instance memory first, then the shared Redis cache (copied into memory on a hit).
 * An empty `sharedKey` keeps the lookup in memory only.
 */
export async function readSsrCache<T>(
  entry: SsrMemoryCacheEntry<T> | undefined,
  sharedKey: string,
  isValid: (result: T) => boolean,
  remember: (entry: SsrMemoryCacheEntry<T>) => void,
): Promise<{ result: T; stale: boolean } | null> {
  const local = readSsrMemoryCache(entry, isValid)
  if (local || !sharedKey) return local
  const shared = await readSharedSsrCache<T>(sharedKey)
  const hit = readSsrMemoryCache(shared ?? undefined, isValid)
  if (hit && shared) remember(shared)
  return hit
}
