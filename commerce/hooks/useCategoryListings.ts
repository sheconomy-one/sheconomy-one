import { useCallback } from 'react'

import {
  categoryListingsCacheKey,
} from '~/commerce/lib/category-loader'
import {
  COMMERCE_PAGE_SIZE,
  fetchCategoryListingsPage,
  type ListingBrowseFilters,
  type ListingSummary,
} from '~/lib/supabase/commerce'

import { usePaginatedFeed } from '~/commerce/hooks/usePaginatedFeed'
import { INVALIDATION_TOPICS } from '~/lib/cache/invalidation'

type UseCategoryListingsOptions = {
  categoryId?: string
  filters?: ListingBrowseFilters
  pageSize?: number
  enabled?: boolean
  initialData?: {
    items: ListingSummary[]
    page: number
    pageSize: number
    hasMore: boolean
    error: string | null
  }
}

export function useCategoryListings({
  categoryId,
  filters = {},
  pageSize = COMMERCE_PAGE_SIZE,
  enabled = true,
  initialData,
}: UseCategoryListingsOptions) {
  // Route params rebuild the filters object every render. Key by value so
  // pagination is not restarted (and frozen) on each parent paint.
  const filterKey = JSON.stringify(filters ?? {})

  const fetchPage = useCallback(
    (page: number) => {
      if (!categoryId) {
        return Promise.resolve({
          items: [] as ListingSummary[],
          page,
          pageSize,
          hasMore: false,
          error: 'Category not found',
        })
      }
      const parsed = JSON.parse(filterKey) as ListingBrowseFilters
      return fetchCategoryListingsPage(categoryId, page, pageSize, parsed)
    },
    [categoryId, filterKey, pageSize],
  )

  const cacheKey = categoryId
    ? categoryListingsCacheKey(categoryId, JSON.parse(filterKey) as ListingBrowseFilters)
    : undefined

  return usePaginatedFeed<ListingSummary>({
    fetchPage,
    enabled: enabled && !!categoryId,
    cacheKey,
    initialData,
    watchKeys: [INVALIDATION_TOPICS.commerceListings, 'feed:category'],
  })
}
