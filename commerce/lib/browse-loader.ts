import type { LoaderProps } from 'one'

import {
  fetchListingFeedPage,
  isBrowseFeedKind,
  BROWSE_FEED_LABELS,
  type BrowseFeedKind,
  type ListingSummary,
  type PaginatedResult,
} from '~/commerce/lib/commerce'
import { CACHE_KEYS } from '~/lib/bootstrap/cache-keys'
import { writeAppCache } from '~/lib/cache/app-cache'
import { currentPathSegmentAfter, peekRouteCache } from '~/lib/cache/route-cache'
import { commerceRoutes } from '~/lib/routes'
import { pageSeo } from '~/lib/seo/seo-helpers'
import { publishSsrPageSeo } from '~/lib/seo/ssr-page-seo-slot'
import { primeSsrCommerceMoney } from '~/lib/currency/ssr-exchange-rates'
import { toUserFacingError } from '~/lib/errors/user-facing'
import { slimStorefrontListingSummary } from '~/lib/listing/listing-storefront-metadata'
import {
  readSsrCache,
  writeSsrMemoryCache,
} from '~/lib/ssr/ssr-memory-cache'

export type BrowseLoaderResult = PaginatedResult<ListingSummary> & {
  kind: BrowseFeedKind | null
}

export function peekBrowseLoaderCache(kind?: string | null): BrowseLoaderResult | null {
  const key = kind ?? currentPathSegmentAfter('browse')
  if (!key) return null
  const cached = peekRouteCache<BrowseLoaderResult>(CACHE_KEYS.browse(key))
  return cached?.items?.length ? cached : null
}

const EMPTY: BrowseLoaderResult = {
  kind: null,
  items: [],
  page: 0,
  pageSize: 24,
  hasMore: false,
  error: null,
}

const BROWSE_SSR_CACHE_KEY = '__sheconomyBrowseSsrCache'
const browseSsrRefreshing = new Set<string>()

function browseSsrCache(): Map<string, { at: number; result: BrowseLoaderResult }> {
  const g = globalThis as Record<string, unknown>
  const existing = g[BROWSE_SSR_CACHE_KEY]
  if (existing instanceof Map) {
    return existing as Map<string, { at: number; result: BrowseLoaderResult }>
  }
  const created = new Map<string, { at: number; result: BrowseLoaderResult }>()
  g[BROWSE_SSR_CACHE_KEY] = created
  return created
}

export async function browseLoader({
  params,
  path,
}: LoaderProps<{ kind?: string }>): Promise<BrowseLoaderResult> {
  const raw = typeof params.kind === 'string' ? params.kind : params.kind?.[0]
  if (!raw || !isBrowseFeedKind(raw)) {
    publishSsrPageSeo(pageSeo({ title: 'Browse', canonicalPath: '/browse' }), path ?? '/browse')
    return EMPTY
  }

  const kind = raw
  const meta = BROWSE_FEED_LABELS[kind]
  publishSsrPageSeo(
    pageSeo({
      title: meta.title,
      description: meta.subtitle,
      canonicalPath: String(commerceRoutes.browse(kind)),
    }),
    path ?? String(commerceRoutes.browse(kind)),
  )

  try {
    if (typeof window === 'undefined') {
      const hit = await readSsrCache(
        browseSsrCache().get(kind),
        `browse:${kind}`,
        (result) => result.items.length > 0,
        (entry) => browseSsrCache().set(kind, entry),
      )
      if (hit) {
        if (hit.stale && !browseSsrRefreshing.has(kind)) {
          browseSsrRefreshing.add(kind)
          void browseLoaderFresh(kind).finally(() => browseSsrRefreshing.delete(kind))
        }
        return hit.result
      }
    }
    return browseLoaderFresh(kind)
  } catch (err) {
    return {
      ...EMPTY,
      kind,
      error: toUserFacingError(err, 'Could not load these products.'),
    }
  }
}

async function browseLoaderFresh(kind: BrowseFeedKind): Promise<BrowseLoaderResult> {
  const [page] = await Promise.all([fetchListingFeedPage(kind, 0), primeSsrCommerceMoney()])
  if (!page.error && page.items.length) {
    void writeAppCache(CACHE_KEYS.listingFeed(kind), {
      items: page.items,
      page: page.page,
      hasMore: page.hasMore,
    })
  }
  const result = {
    ...page,
    items: page.items.map(slimStorefrontListingSummary),
    kind,
  }
  if (result.items.length) {
    void writeAppCache(CACHE_KEYS.browse(kind), result)
  }
  if (typeof window === 'undefined' && result.items.length) {
    browseSsrCache().set(kind, writeSsrMemoryCache(result, `browse:${kind}`))
  }
  return result
}
