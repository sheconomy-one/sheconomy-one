import { Platform } from 'react-native'

import { fetchHomeBootstrap } from '~/commerce/lib/commerce'
import { organizationJsonLd } from '~/lib/seo/json-ld'
import { DEFAULT_DESCRIPTION, SITE_NAME } from '~/lib/seo/seo'
import { publishSsrPageSeo } from '~/lib/seo/ssr-page-seo-slot'
import { seedHomeFeedCaches } from '~/lib/bootstrap/home-feed-cache'
import { CACHE_KEYS } from '~/lib/bootstrap/cache-keys'
import { hydrateAppCache, peekAppCache, writeAppCache } from '~/lib/cache/app-cache'
import { peekRouteCache } from '~/lib/cache/route-cache'
import { toUserFacingError } from '~/lib/errors/user-facing'
import { readSsrCache, writeSsrMemoryCache } from '~/lib/ssr/ssr-memory-cache'

// The HTML is CDN-cached with stale-while-revalidate, so visitors rarely wait on
// this. A short budget shipped `data: null` while the render (which calls the
// loader again) already had data, and that mismatched page stayed cached.
const HOME_SSR_BUDGET_MS = 8_000
const HOME_SSR_CACHE_KEY = '__sheconomyHomeSsrCache'
const HOME_SHARED_CACHE_KEY = 'home'
let homeSsrRefreshing = false

export type HomeLoaderPayload = {
  data: Awaited<ReturnType<typeof fetchHomeBootstrap>>['data']
  error: string | null
}

export function peekHomeLoaderCache(): HomeLoaderPayload | null {
  const cached = peekRouteCache<HomeLoaderPayload>(CACHE_KEYS.home)
  return cached?.data ? cached : null
}

type HomeSsrCacheEntry = { at: number; result: HomeLoaderPayload }

function homeSsrCache(): { current?: HomeSsrCacheEntry } {
  const g = globalThis as typeof globalThis & {
    [HOME_SSR_CACHE_KEY]?: { current?: HomeSsrCacheEntry }
  }
  if (!g[HOME_SSR_CACHE_KEY]) g[HOME_SSR_CACHE_KEY] = {}
  return g[HOME_SSR_CACHE_KEY]!
}

async function loadHomePayload(): Promise<HomeLoaderPayload> {
  const { data, error, feedSeeds } = await fetchHomeBootstrap()
  if (feedSeeds) {
    seedHomeFeedCaches(feedSeeds)
  }
  const payload: HomeLoaderPayload = {
    data,
    error: error
      ? toUserFacingError(error, 'We couldn’t load shops right now. Please try again shortly.')
      : null,
  }
  void writeAppCache(CACHE_KEYS.home, payload)
  return payload
}

/** Fetch home bootstrap; persist for next cold start / offline paint. */
export async function homeLoader() {
  publishSsrPageSeo(
    {
      title: `${SITE_NAME} — Marketplace & Community for Women`,
      description: DEFAULT_DESCRIPTION,
      jsonLd: organizationJsonLd(),
    },
    '/',
  )

  if (Platform.OS !== 'web') {
    await hydrateAppCache([CACHE_KEYS.home])
    const cached = peekAppCache<HomeLoaderPayload>(CACHE_KEYS.home)
    if (cached?.data) {
      void loadHomePayload()
      return cached
    }
    return loadHomePayload()
  }

  const clientHit = peekHomeLoaderCache()
  if (clientHit) {
    void loadHomePayload()
    return clientHit
  }

  const hit = await readSsrCache(
    homeSsrCache().current,
    HOME_SHARED_CACHE_KEY,
    (result) => Boolean(result.data),
    (entry) => {
      homeSsrCache().current = entry
    },
  )
  if (hit) {
    if (hit.stale && !homeSsrRefreshing) {
      homeSsrRefreshing = true
      void loadHomePayload()
        .then((payload) => {
          if (payload.data) {
            homeSsrCache().current = writeSsrMemoryCache(payload, HOME_SHARED_CACHE_KEY)
          }
        })
        .finally(() => {
          homeSsrRefreshing = false
        })
    }
    return hit.result
  }

  const pending = loadHomePayload()
  const timed = await Promise.race([
    pending,
    new Promise<HomeLoaderPayload>((resolve) => {
      setTimeout(() => resolve({ data: null, error: null }), HOME_SSR_BUDGET_MS)
    }),
  ])

  void pending
    .then((payload) => {
      if (payload.data) {
        homeSsrCache().current = writeSsrMemoryCache(payload, HOME_SHARED_CACHE_KEY)
      }
    })
    .catch(() => {})

  if (timed.data) homeSsrCache().current = writeSsrMemoryCache(timed)
  return timed
}
