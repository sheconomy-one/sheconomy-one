import { clearAppCache, readAppCache, writeAppCache } from '~/lib/cache/app-cache'

/**
 * Last-session disk copies of per-entity route loaders (listing, shop, category)
 * so reopening one paints instantly after an app restart. Android AsyncStorage
 * has a small default quota, so only the most recent routes are kept.
 */

export const MAX_ROUTE_DISK_ENTRIES = 40
export const ROUTE_DISK_INDEX_KEY = 'route-disk-cache:index'

let queue: Promise<void> = Promise.resolve()

/** Loader results that are empty or errored must not replace a good copy. */
export function isCacheableRouteResult(value: unknown): boolean {
  if (value == null) return false
  if (typeof value !== 'object') return true
  const record = value as Record<string, unknown>
  if (typeof record.error === 'string' && record.error) return false
  if ('data' in record && record.data == null) return false
  return true
}

export function nextRouteDiskIndex(index: string[], key: string): { index: string[]; evicted: string[] } {
  const next = [key, ...index.filter((k) => k !== key)]
  return {
    index: next.slice(0, MAX_ROUTE_DISK_ENTRIES),
    evicted: next.slice(MAX_ROUTE_DISK_ENTRIES),
  }
}

export function rememberRouteResult<T>(key: string, value: T): Promise<void> {
  if (!isCacheableRouteResult(value)) return queue
  queue = queue
    .then(async () => {
      const current = (await readAppCache<string[]>(ROUTE_DISK_INDEX_KEY)) ?? []
      const { index, evicted } = nextRouteDiskIndex(Array.isArray(current) ? current : [], key)
      await writeAppCache(key, value)
      await writeAppCache(ROUTE_DISK_INDEX_KEY, index)
      await Promise.all(evicted.map((k) => clearAppCache(k)))
    })
    .catch(() => {})
  return queue
}
