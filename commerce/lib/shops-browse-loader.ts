import {
  COMMERCE_PAGE_SIZE,
  fetchShopsBrowsePage,
  type ShopSummary,
} from '~/commerce/lib/commerce'
import { DEFAULT_SHOP_BROWSE_FILTERS } from '~/commerce/lib/shop-filters'
import { CACHE_KEYS } from '~/lib/bootstrap/cache-keys'
import { hydrateAppCache, peekAppCache, writeAppCache } from '~/lib/cache/app-cache'
import { peekRouteCache } from '~/lib/cache/route-cache'
import { canPaintFeedCache } from '~/lib/cache/web-hydrate'
import { toUserFacingError } from '~/lib/errors/user-facing'
import { pageSeo } from '~/lib/seo/seo-helpers'
import { publishSsrPageSeo } from '~/lib/seo/ssr-page-seo-slot'
import {
  readSsrCache,
  writeSsrMemoryCache,
} from '~/lib/ssr/ssr-memory-cache'

export type ShopsBrowseLoaderResult = {
  items: ShopSummary[]
  page: number
  pageSize: number
  hasMore: boolean
  totalCount: number
  error: string | null
}

const SHOPS_SSR_BUDGET_MS = 8_000
const SHOPS_SSR_CACHE_KEY = '__sheconomyShopsSsrCache'
let shopsSsrRefreshing = false

type ShopsSsrCacheEntry = { at: number; result: ShopsBrowseLoaderResult }

function shopsSsrCache(): { current?: ShopsSsrCacheEntry } {
  const g = globalThis as typeof globalThis & {
    [SHOPS_SSR_CACHE_KEY]?: { current?: ShopsSsrCacheEntry }
  }
  if (!g[SHOPS_SSR_CACHE_KEY]) g[SHOPS_SSR_CACHE_KEY] = {}
  return g[SHOPS_SSR_CACHE_KEY]!
}

export function peekShopsBrowseCache(): ShopsBrowseLoaderResult | null {
  const cached = peekRouteCache<ShopsBrowseLoaderResult>(CACHE_KEYS.shopsBrowse)
  if (cached?.items?.length) return cached
  const page = peekRouteCache<{
    items: ShopSummary[]
    page: number
    hasMore: boolean
  }>(`${CACHE_KEYS.shopsBrowse}:${DEFAULT_SHOP_BROWSE_FILTERS.sort}:${DEFAULT_SHOP_BROWSE_FILTERS.country}`)
  if (!page?.items?.length) return null
  return {
    items: page.items,
    page: page.page,
    pageSize: COMMERCE_PAGE_SIZE,
    hasMore: page.hasMore,
    totalCount: page.items.length,
    error: null,
  }
}

export async function shopsBrowseLoader(): Promise<ShopsBrowseLoaderResult> {
  publishSsrPageSeo(pageSeo({ title: 'Discover Shops' }), '/shops')

  const clientHit = peekShopsBrowseCache()
  if (clientHit) {
    void shopsBrowseLoaderFresh()
    return clientHit
  }

  if (typeof window !== 'undefined' && canPaintFeedCache()) {
    await hydrateAppCache([
      CACHE_KEYS.shopsBrowse,
      `${CACHE_KEYS.shopsBrowse}:${DEFAULT_SHOP_BROWSE_FILTERS.sort}:${DEFAULT_SHOP_BROWSE_FILTERS.country}`,
    ])
    const hydrated = peekAppCache<ShopsBrowseLoaderResult>(CACHE_KEYS.shopsBrowse)
    if (hydrated?.items?.length) {
      void shopsBrowseLoaderFresh()
      return hydrated
    }
  }

  if (typeof window === 'undefined') {
    const hit = await readSsrCache(
      shopsSsrCache().current,
      'shops-browse',
      (result) => result.items.length > 0,
      (entry) => {
        shopsSsrCache().current = entry
      },
    )
    if (hit) {
      if (hit.stale && !shopsSsrRefreshing) {
        shopsSsrRefreshing = true
        void shopsBrowseLoaderFresh().finally(() => {
          shopsSsrRefreshing = false
        })
      }
      return hit.result
    }
  }

  return shopsBrowseLoaderFresh()
}

async function shopsBrowseLoaderFresh(): Promise<ShopsBrowseLoaderResult> {

  const pending = fetchShopsBrowsePage(0, COMMERCE_PAGE_SIZE, {
    sort: DEFAULT_SHOP_BROWSE_FILTERS.sort,
    country: DEFAULT_SHOP_BROWSE_FILTERS.country,
  })

  const timed = await Promise.race([
    pending,
    new Promise<null>((resolve) => {
      setTimeout(() => resolve(null), SHOPS_SSR_BUDGET_MS)
    }),
  ])

  const result =
    timed ??
    ({
      items: [],
      page: 0,
      pageSize: COMMERCE_PAGE_SIZE,
      hasMore: true,
      totalCount: 0,
      error: null,
    } as const)

  if (result.items.length) {
    void writeAppCache(
      `${CACHE_KEYS.shopsBrowse}:${DEFAULT_SHOP_BROWSE_FILTERS.sort}:${DEFAULT_SHOP_BROWSE_FILTERS.country}`,
      { items: result.items, page: result.page, hasMore: result.hasMore },
    )
  }

  const payload: ShopsBrowseLoaderResult = {
    items: result.items,
    page: result.page,
    pageSize: result.pageSize,
    hasMore: result.hasMore,
    totalCount: result.totalCount,
    error: result.error
      ? toUserFacingError(result.error, 'We couldn’t load shops right now. Please try again shortly.')
      : null,
  }
  if (payload.items.length) {
    void writeAppCache(CACHE_KEYS.shopsBrowse, payload)
  }
  if (typeof window === 'undefined' && payload.items.length) {
    shopsSsrCache().current = writeSsrMemoryCache(payload, 'shops-browse')
  }
  return payload
}
