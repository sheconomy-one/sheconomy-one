import { useCallback, useEffect } from 'react'

import { CACHE_KEYS } from '~/lib/bootstrap/cache-keys'
import {
  CATEGORY_RAIL_PAGE_SIZE,
  fetchCategoriesPage,
  subscribeToStorefrontCategoryCoverUpdates,
  type CategorySummary,
} from '~/lib/supabase/commerce'

import { usePaginatedFeed } from '~/commerce/hooks/usePaginatedFeed'

export function useCategoriesFeed(
  enabled = true,
  initialData?: Awaited<ReturnType<typeof fetchCategoriesPage>>,
) {
  const fetchPage = useCallback(
    (page: number) => fetchCategoriesPage(page, CATEGORY_RAIL_PAGE_SIZE),
    [],
  )

  const feed = usePaginatedFeed<CategorySummary>({
    fetchPage,
    enabled,
    cacheKey: CACHE_KEYS.categories,
    initialData,
  })

  useEffect(
    () => subscribeToStorefrontCategoryCoverUpdates(feed.refresh),
    [feed.refresh],
  )

  return feed
}
