import {
  COMMERCE_PAGE_SIZE,
  fetchShopsBrowsePage,
  type ShopSummary,
} from '~/commerce/lib/commerce'
import { DEFAULT_SHOP_BROWSE_FILTERS } from '~/commerce/lib/shop-filters'
import { CACHE_KEYS } from '~/lib/bootstrap/cache-keys'
import { writeAppCache } from '~/lib/cache/app-cache'
import { toUserFacingError } from '~/lib/errors/user-facing'
import { pageSeo } from '~/lib/seo/seo-helpers'
import { publishSsrPageSeo } from '~/lib/seo/ssr-page-seo-slot'

export type ShopsBrowseLoaderResult = {
  items: ShopSummary[]
  page: number
  pageSize: number
  hasMore: boolean
  totalCount: number
  error: string | null
}

const SHOPS_SSR_BUDGET_MS = 2_200

export async function shopsBrowseLoader(): Promise<ShopsBrowseLoaderResult> {
  publishSsrPageSeo(pageSeo({ title: 'Discover Shops' }), '/shops')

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

  return {
    items: result.items,
    page: result.page,
    pageSize: result.pageSize,
    hasMore: result.hasMore,
    totalCount: result.totalCount,
    error: result.error
      ? toUserFacingError(result.error, 'We couldn’t load shops right now. Please try again shortly.')
      : null,
  }
}
