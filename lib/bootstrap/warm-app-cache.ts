import { Platform } from 'react-native'

import { prefetchListingCardImages } from '~/commerce/lib/images/prefetch-listing-images'
import { CACHE_KEYS } from '~/lib/bootstrap/cache-keys'
import { shouldSkipBackgroundPrefetch } from '~/lib/connectivity/network-quality'
import { scheduleIdle } from '~/lib/schedule-idle'
import { seedNativeLoaderCache } from '~/lib/bootstrap/native-loader-cache'
import { hydrateAppCache, hydrateAppCacheSync, peekAppCache, readAppCache } from '~/lib/cache/app-cache'
import { ROUTE_DISK_INDEX_KEY } from '~/lib/cache/route-disk-cache'

/** Keys that make cold start feel instant when restored from disk. */
export const CRITICAL_APP_CACHE_KEYS = [
  CACHE_KEYS.home,
  CACHE_KEYS.categories,
  CACHE_KEYS.shops,
  CACHE_KEYS.listingFeed('physical'),
  CACHE_KEYS.listingFeed('digital'),
  CACHE_KEYS.listingFeed('trending'),
  CACHE_KEYS.listingFeed('featured'),
  CACHE_KEYS.listingFeed('latest'),
  `${CACHE_KEYS.community}:recent`,
  `${CACHE_KEYS.shopsBrowse}:rating_high:all`,
  CACHE_KEYS.shopsBrowse,
  CACHE_KEYS.classesVideo,
  CACHE_KEYS.classesAudio,
  `${CACHE_KEYS.classesVideo}:all:all`,
  `${CACHE_KEYS.classesAudio}:all:all`,
  ROUTE_DISK_INDEX_KEY,
] as const

let warmed = false
let hydratePromise: Promise<void> | null = null

type ListingFeedSnapshot = {
  items?: Array<{ image_urls?: string[] | null; image_url?: string | null }>
}

function prefetchCachedListingImages(): void {
  if (Platform.OS === 'web') return
  if (shouldSkipBackgroundPrefetch()) return
  // Only the first home rail — warming every feed at launch starved category photos.
  scheduleIdle(() => {
    const snapshot = peekAppCache<ListingFeedSnapshot>(CACHE_KEYS.listingFeed('physical'))
    if (snapshot?.items?.length) prefetchListingCardImages(snapshot.items.slice(0, 4))
  }, 1800)
}

function seedNativeRoutesFromMemory(routeKeys: string[]): void {
  const home = peekAppCache(CACHE_KEYS.home)
  if (home != null) seedNativeLoaderCache(CACHE_KEYS.home, home)
  for (const key of [
    CACHE_KEYS.shopsBrowse,
    CACHE_KEYS.classesVideo,
    CACHE_KEYS.classesAudio,
    ...routeKeys,
  ]) {
    const value = peekAppCache(key)
    if (value != null) seedNativeLoaderCache(key, value)
  }
}

/**
 * Hydrate memory cache from disk and seed native route loaders.
 * Safe to call multiple times; runs once per JS runtime.
 */
export function warmCriticalAppCaches(): void {
  void ensureAppCacheHydrated()
}

/** Resolves after the last session's disk cache is in memory. */
export function ensureAppCacheHydrated(): Promise<void> {
  if (hydratePromise) return hydratePromise

  hydratePromise = (async () => {
    if (warmed && Platform.OS === 'web') return
    warmed = true

    if (Platform.OS === 'web') {
      hydrateAppCacheSync([...CRITICAL_APP_CACHE_KEYS])
      return
    }

    await hydrateAppCache([...CRITICAL_APP_CACHE_KEYS])
    const index = (await readAppCache<string[]>(ROUTE_DISK_INDEX_KEY)) ?? []
    const routeKeys = Array.isArray(index) ? index.filter((key) => typeof key === 'string') : []
    if (routeKeys.length) await hydrateAppCache(routeKeys)
    seedNativeRoutesFromMemory(routeKeys)
    prefetchCachedListingImages()
  })().catch(() => {})

  return hydratePromise
}
