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

export function writeSsrMemoryCache<T>(result: T): SsrMemoryCacheEntry<T> {
  return { at: Date.now(), result }
}
