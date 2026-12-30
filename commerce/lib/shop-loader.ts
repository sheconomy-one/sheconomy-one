import type { LoaderProps } from 'one'

import { isTestStoreMetadata } from '~/commerce/lib/listing-visibility'
import { isUuid, slugifyTitle } from '~/commerce/lib/seo-urls'
import { safeDecodeURIComponent } from '~/lib/url/safe-decode'
import { escapeIlikePattern } from '~/lib/url/like'
import { toTitleCase } from '~/lib/text-case'
import {
  normalizeShopAddress,
  type ShopAddress,
  type ShopOwnerProfile,
} from '~/commerce/lib/shop-location'
import { supabase } from '~/lib/supabase'
import type { Tables } from '~/lib/supabase'
import { BRAND_NAME } from '~/config/brand'
import { commerceRoutes } from '~/lib/routes'
import { pageSeo, plainSnippet } from '~/lib/seo/seo-helpers'
import { publishSsrPageSeo } from '~/lib/seo/ssr-page-seo-slot'
import { primeSsrCommerceMoney } from '~/lib/currency/ssr-exchange-rates'
import { toUserFacingError } from '~/lib/errors/user-facing'
import {
  COMMERCE_PAGE_SIZE,
  fetchListingFeedPage,
  type ListingSummary,
  type PaginatedResult,
} from '~/commerce/lib/commerce'
import { slimStorefrontListingSummary } from '~/lib/listing/listing-storefront-metadata'
import {
  readSsrCache,
  writeSsrMemoryCache,
} from '~/lib/ssr/ssr-memory-cache'
import { CACHE_KEYS } from '~/lib/bootstrap/cache-keys'
import { peekAppCache, writeAppCache } from '~/lib/cache/app-cache'
import { currentPathSegmentAfter, peekRouteCache } from '~/lib/cache/route-cache'

export type ShopDetail = Pick<
  Tables<'shops'>,
  | 'id'
  | 'shop_name'
  | 'shop_description'
  | 'logo_url'
  | 'shop_email'
  | 'shop_phone_number'
  | 'shop_currency'
  | 'average_rating'
  | 'total_reviews'
  | 'verified'
  | 'is_active'
  | 'user_id'
  | 'slug'
  | 'website_url'
  | 'created_at'
  | 'shop_metadata'
> & {
  owner: ShopOwnerProfile | null
  address: ShopAddress | null
}

export const SHOP_DETAIL_SELECT = `
  id,
  shop_name,
  shop_description,
  logo_url,
  shop_email,
  shop_phone_number,
  shop_currency,
  average_rating,
  total_reviews,
  verified,
  is_active,
  user_id,
  slug,
  website_url,
  created_at,
  shop_metadata,
  shop_addresses(city, state, country, postal_code)
`

const OWNER_SELECT =
  'id, full_name, username, avatar_url, headline, location, is_verified, blue_verified'

type ShopRow = Omit<ShopDetail, 'owner' | 'address'> & {
  shop_addresses?: unknown
}

async function loadShopOwner(userId: string): Promise<ShopOwnerProfile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select(OWNER_SELECT)
    .eq('id', userId)
    .maybeSingle()

  if (error || !data) return null
  return data
}

function mapShopRow(row: ShopRow): ShopDetail {
  const { shop_addresses, ...shop } = row
  return {
    ...shop,
    shop_name: toTitleCase(shop.shop_name) || shop.shop_name,
    owner: null,
    address: normalizeShopAddress(shop_addresses),
  }
}

export type ShopLoaderResult = {
  data: ShopDetail | null
  error: string | null
  listings?: PaginatedResult<ListingSummary> | null
}

const EMPTY_SHOP_LISTINGS: PaginatedResult<ListingSummary> = {
  items: [],
  page: 0,
  pageSize: COMMERCE_PAGE_SIZE,
  hasMore: false,
  error: null,
}

export async function fetchShopDetail(shopRef: string): Promise<ShopLoaderResult> {
  try {
    const result = await attachShopOwner(await fetchShopDetailInner(shopRef))
    persistShopLoaderCache(shopRef, result)
    return result
  } catch (err) {
    return { data: null, error: toUserFacingError(err, 'This shop could not be loaded.') }
  }
}

async function fetchShopDetailInner(shopRef: string): Promise<ShopLoaderResult> {
  shopRef = safeDecodeURIComponent(shopRef, shopRef)
  let shopResult = isUuid(shopRef)
    ? await supabase.from('shops').select(SHOP_DETAIL_SELECT).eq('id', shopRef).maybeSingle()
    : await supabase.from('shops').select(SHOP_DETAIL_SELECT).eq('slug', shopRef).maybeSingle()

  if (!shopResult.data && !isUuid(shopRef)) {
    const slugGuess = shopRef.replace(/-/g, ' ')
    shopResult = await supabase
      .from('shops')
      .select(SHOP_DETAIL_SELECT)
      .ilike('shop_name', escapeIlikePattern(slugGuess))
      .maybeSingle()
    const matchedName = String(shopResult.data?.shop_name ?? '')
    const nameMatches =
      matchedName.trim().toLowerCase() === slugGuess.trim().toLowerCase() ||
      slugifyTitle(matchedName) === shopRef.toLowerCase()
    if (shopResult.data && !nameMatches) {
      shopResult = { data: null, error: null }
    }
  }

  if (!shopResult.data && isUuid(shopRef)) {
    shopResult = await supabase.from('shops').select(SHOP_DETAIL_SELECT).eq('id', shopRef).maybeSingle()
  }

  if (shopResult.error || !shopResult.data) {
    return { data: null, error: 'Shop not found' }
  }

  const mappedShop = mapShopRow(shopResult.data as ShopRow)

  // Test stores stay private. If RLS returned the row, the viewer is owner/team/admin.
  // Guests never get the row once public shop policies exclude is_test_store.
  if (isTestStoreMetadata(mappedShop.shop_metadata)) {
    const { data: sessionData } = await supabase.auth.getSession()
    if (!sessionData.session?.user?.id) {
      return { data: null, error: 'Shop not found' }
    }
  }

  return {
    data: mappedShop,
    error: null,
  }
}

async function attachShopOwner(result: ShopLoaderResult): Promise<ShopLoaderResult> {
  if (!result.data?.user_id) return result
  const owner = await loadShopOwner(result.data.user_id)
  return {
    ...result,
    data: {
      ...result.data,
      owner,
    },
  }
}

const SHOP_SSR_CACHE_KEY = '__sheconomyShopSsrCache'

type ShopSsrCacheEntry = { at: number; result: ShopLoaderResult }
const shopSsrRefreshing = new Set<string>()

function shopSsrCache(): Map<string, ShopSsrCacheEntry> {
  const g = globalThis as typeof globalThis & {
    [SHOP_SSR_CACHE_KEY]?: Map<string, ShopSsrCacheEntry>
  }
  if (!g[SHOP_SSR_CACHE_KEY]) g[SHOP_SSR_CACHE_KEY] = new Map()
  return g[SHOP_SSR_CACHE_KEY]!
}

function publishShopSeo(result: ShopLoaderResult, slug: string, path?: string | null) {
  if (result.data) {
    publishSsrPageSeo(
      pageSeo({
        title: result.data.shop_name,
        description:
          plainSnippet(result.data.shop_description) ||
          `Shop ${result.data.shop_name} on ${BRAND_NAME} — browse products from this women-led business.`,
        image: result.data.logo_url ?? null,
        canonicalPath: String(commerceRoutes.shop(result.data.slug ?? slug)),
      }),
      path ?? String(commerceRoutes.shop(result.data.slug ?? slug)),
    )
    return
  }
  publishSsrPageSeo(null, path)
}

async function loadShopFresh(slug: string, path?: string | null): Promise<ShopLoaderResult> {
  let result: ShopLoaderResult
  try {
    const [detail] = await Promise.all([
      fetchShopDetailInner(slug).catch((err) => ({
        data: null,
        error: toUserFacingError(err, 'This shop could not be loaded.'),
      })),
      primeSsrCommerceMoney(),
    ])
    result = detail
  } catch (err) {
    return {
      data: null,
      error: toUserFacingError(err, 'This shop could not be loaded.'),
      listings: EMPTY_SHOP_LISTINGS,
    }
  }
  if (result.data?.id) {
    try {
      const [withOwner, listings] = await Promise.all([
        attachShopOwner(result),
        fetchListingFeedPage('shop', 0, { shopId: result.data.id }),
      ])
      result = {
        ...withOwner,
        listings: {
          ...listings,
          items: listings.items.map(slimStorefrontListingSummary),
        },
      }
    } catch {
      result = { ...(await attachShopOwner(result)), listings: EMPTY_SHOP_LISTINGS }
    }
  } else {
    result = { ...(await attachShopOwner(result)), listings: EMPTY_SHOP_LISTINGS }
  }
  publishShopSeo(result, slug, path)
  if (typeof window === 'undefined' && result.data) {
    shopSsrCache().set(slug, writeSsrMemoryCache(result, `shop:${slug}`))
  }
  persistShopLoaderCache(slug, result)
  return result
}

function persistShopLoaderCache(requestRef: string, result: ShopLoaderResult) {
  if (!result.data) return
  const previous = peekAppCache<ShopLoaderResult>(CACHE_KEYS.shop(requestRef))
  const next: ShopLoaderResult = {
    ...result,
    listings: result.listings ?? previous?.listings,
  }
  void writeAppCache(CACHE_KEYS.shop(requestRef), next)
  if (result.data.slug && result.data.slug !== requestRef) {
    void writeAppCache(CACHE_KEYS.shop(result.data.slug), next)
  }
  if (result.data.id && result.data.id !== requestRef) {
    void writeAppCache(CACHE_KEYS.shop(result.data.id), next)
  }
}

export function peekShopLoaderCache(slug?: string | null): ShopLoaderResult | null {
  const key = slug ?? currentPathSegmentAfter('shop')
  if (!key) return null
  const cached = peekRouteCache<ShopLoaderResult>(CACHE_KEYS.shop(key))
  return cached?.data ? cached : null
}

export async function shopLoader({
  params,
  path,
}: LoaderProps<{ slug?: string }>): Promise<ShopLoaderResult> {
  const slug = typeof params.slug === 'string' ? params.slug : params.slug?.[0]
  if (!slug) return { data: null, error: 'Shop not found', listings: EMPTY_SHOP_LISTINGS }
  if (typeof window === 'undefined') {
    const hit = await readSsrCache(
      shopSsrCache().get(slug),
      `shop:${slug}`,
      (result) => Boolean(result.data),
      (entry) => shopSsrCache().set(slug, entry),
    )
    if (hit) {
      publishShopSeo(hit.result, slug, path)
      if (hit.stale && !shopSsrRefreshing.has(slug)) {
        shopSsrRefreshing.add(slug)
        void loadShopFresh(slug, path).finally(() => shopSsrRefreshing.delete(slug))
      }
      return hit.result
    }
  }
  return loadShopFresh(slug, path)
}
