import { useCallback } from 'react'

import { CACHE_KEYS } from '~/lib/bootstrap/cache-keys'
import { INVALIDATION_TOPICS } from '~/lib/cache/invalidation'
import {
  fetchCommunityFeedPage,
  type CommunityPost,
  type FeedContentFilter,
  type FeedSort,
  type PaginatedPostsResult,
} from '~/community/lib/community'

import { usePaginatedFeed } from '~/commerce/hooks/usePaginatedFeed'

function communityCacheKey(sort: FeedSort, feed?: FeedContentFilter) {
  return feed ? `${CACHE_KEYS.community}:${sort}:${feed}` : `${CACHE_KEYS.community}:${sort}`
}

export function useCommunityFeed(
  enabled = true,
  sort: FeedSort = 'recent',
  feed?: FeedContentFilter,
  initialData?: PaginatedPostsResult | null,
) {
  const fetchPage = useCallback(
    (page: number) => fetchCommunityFeedPage(page, undefined, sort, feed),
    [feed, sort],
  )

  return usePaginatedFeed<CommunityPost>({
    fetchPage,
    enabled,
    cacheKey: communityCacheKey(sort, feed),
    initialData: initialData && !initialData.error ? initialData : undefined,
    watchKeys: [INVALIDATION_TOPICS.communityPosts],
  })
}
