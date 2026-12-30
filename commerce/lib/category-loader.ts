import type { LoaderProps } from 'one'

import {
  COMMERCE_PAGE_SIZE,
  fetchCategoryBySlug,
  fetchCategoryListingsPage,
  type CategorySummary,
  type ListingSummary,
} from '~/commerce/lib/commerce'
import {
  listingBrowseFiltersFromRouteParams,
  type ListingBrowseFilters,
} from '~/commerce/lib/filters'
import { BRAND_NAME } from '~/config/brand'
import { CACHE_KEYS } from '~/lib/bootstrap/cache-keys'
import { writeAppCache } from '~/lib/cache/app-cache'
import { currentPathSegmentAfter, peekRouteCache } from '~/lib/cache/route-cache'
import { commerceRoutes } from '~/lib/routes'
import { pageSeo } from '~/lib/seo/seo-helpers'
import { publishSsrPageSeo } from '~/lib/seo/ssr-page-seo-slot'
import { primeSsrCommerceMoney } from '~/lib/currency/ssr-exchange-rates'
import { toUserFacingError } from '~/lib/errors/user-facing'
import { slimStorefrontListingSummary } from '~/lib/listing/listing-storefront-metadata'
import { readSsrCache, writeSsrMemoryCache } from '~/lib/ssr/ssr-memory-cache'

export type CategoryLoaderResult = {
  category: CategorySummary | null
  listings: ListingSummary[]
  hasMore: boolean
  filters: ListingBrowseFilters
  error: string | null
}

export function categoryListingsCacheKey(categoryId: string, filters: ListingBrowseFilters) {
  return `${CACHE_KEYS.categoryListings(categoryId)}:${JSON.stringify(filters)}`
}

export function peekCategoryLoaderCache(slug?: string | null): CategoryLoaderResult | null {
  const key = slug ?? currentPathSegmentAfter('category')
  if (!key) return null
  const cached = peekRouteCache<CategoryLoaderResult>(CACHE_KEYS.category(key))
  return cached?.category ? cached : null
}

const CATEGORY_SSR_CACHE_KEY = '__sheconomyCategorySsrCache'
const categorySsrRefreshing = new Set<string>()

function categorySsrCache(): Map<string, { at: number; result: CategoryLoaderResult }> {
  const g = globalThis as Record<string, unknown>
  const existing = g[CATEGORY_SSR_CACHE_KEY]
  if (existing instanceof Map) {
    return existing as Map<string, { at: number; result: CategoryLoaderResult }>
  }
  const created = new Map<string, { at: number; result: CategoryLoaderResult }>()
  g[CATEGORY_SSR_CACHE_KEY] = created
  return created
}

function categorySsrKey(slug: string, filters: ListingBrowseFilters) {
  return `${slug}:${JSON.stringify(filters)}`
}

export async function fetchCategoryPageData(
  slug: string,
  filters: ListingBrowseFilters = {},
): Promise<CategoryLoaderResult> {
  let category: CategorySummary | null = null
  let error: string | null = null
  try {
    ;({ data: category, error } = await fetchCategoryBySlug(slug))
  } catch (err) {
    return {
      category: null,
      listings: [],
      hasMore: false,
      filters,
      error: toUserFacingError(err, 'This category could not be loaded.'),
    }
  }
  if (error) {
    return { category: null, listings: [], hasMore: false, filters, error }
  }
  if (!category) {
    return { category: null, listings: [], hasMore: false, filters, error: null }
  }

  const page = await fetchCategoryListingsPage(category.category_id, 0, COMMERCE_PAGE_SIZE, filters)
  if (!page.error) {
    void writeAppCache(categoryListingsCacheKey(category.category_id, filters), {
      items: page.items,
      page: 0,
      hasMore: page.hasMore,
    })
  }
  return {
    category,
    listings: page.items.map(slimStorefrontListingSummary),
    hasMore: page.hasMore,
    filters,
    error: page.error,
  }
}

function publishCategorySeo(result: CategoryLoaderResult, slug: string, path?: string | null) {
  if (!result.category) {
    publishSsrPageSeo(null, path)
    return
  }
  const name = result.category.category || result.category.seo_name
  publishSsrPageSeo(
    pageSeo({
      title: name,
      description: `Shop ${name} from women-led businesses on ${BRAND_NAME}.`,
      image: result.category.category_image_url,
      canonicalPath: String(commerceRoutes.category(slug)),
    }),
    path ?? String(commerceRoutes.category(slug)),
  )
}

export async function categoryLoader({
  params,
  path,
  search,
}: LoaderProps<{ slug?: string }>): Promise<CategoryLoaderResult> {
  const slug = typeof params.slug === 'string' ? params.slug : params.slug?.[0]
  if (!slug) {
    return { category: null, listings: [], hasMore: false, filters: {}, error: 'Category not found' }
  }

  let filters: ListingBrowseFilters = {}
  const query = search ?? (typeof path === 'string' && path.includes('?') ? path.slice(path.indexOf('?') + 1) : '')
  if (query) {
    filters = listingBrowseFiltersFromRouteParams(Object.fromEntries(new URLSearchParams(query)))
  }

  try {
    const cacheKey = categorySsrKey(slug, filters)
    // Filtered URLs are unbounded, so only the plain category page is shared.
    const sharedKey = Object.keys(filters).length ? '' : `category:${slug}`
    if (typeof window === 'undefined') {
      const hit = await readSsrCache(
        categorySsrCache().get(cacheKey),
        sharedKey,
        (result) => Boolean(result.category),
        (entry) => categorySsrCache().set(cacheKey, entry),
      )
      if (hit) {
        publishCategorySeo(hit.result, slug, path)
        if (hit.stale && !categorySsrRefreshing.has(cacheKey)) {
          categorySsrRefreshing.add(cacheKey)
          void fetchCategoryPageData(slug, filters)
            .then((result) => {
              if (result.category) {
                categorySsrCache().set(cacheKey, writeSsrMemoryCache(result, sharedKey))
              }
            })
            .finally(() => categorySsrRefreshing.delete(cacheKey))
        }
        return hit.result
      }
    }
    const [result] = await Promise.all([fetchCategoryPageData(slug, filters), primeSsrCommerceMoney()])
    if (typeof window === 'undefined' && result.category) {
      categorySsrCache().set(cacheKey, writeSsrMemoryCache(result, sharedKey))
    }
    if (result.category && Object.keys(filters).length === 0) {
      void writeAppCache(CACHE_KEYS.category(slug), result)
    }
    publishCategorySeo(result, slug, path)
    return result
  } catch (err) {
    return {
      category: null,
      listings: [],
      hasMore: false,
      filters,
      error: toUserFacingError(err, 'This category could not be loaded.'),
    }
  }
}
