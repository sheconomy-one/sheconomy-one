import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import {
  fetchShopReviews,
  mergeReviewSummary,
  type PublicReview,
  type ReviewSummary,
} from '~/commerce/lib/reviews'
import { INVALIDATION_TOPICS } from '~/lib/cache/invalidation'
import { useAutoRefresh } from '~/lib/cache/useAutoRefresh'

export function useShopReviews(
  shopId?: string,
  stored?: { averageRating?: number | null; totalReviews?: number | null },
  options?: { enabled?: boolean },
) {
  const enabled = options?.enabled ?? true
  const [reviews, setReviews] = useState<PublicReview[]>([])
  const [computed, setComputed] = useState<ReviewSummary | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const hasReviewsRef = useRef(false)
  hasReviewsRef.current = reviews.length > 0

  const load = useCallback(
    (silent = false) => {
      if (!shopId || !enabled) {
        if (!shopId) {
          setReviews([])
          setComputed(null)
        }
        setIsLoading(false)
        return Promise.resolve()
      }
      if (!silent || !hasReviewsRef.current) setIsLoading(true)
      setError(null)
      return fetchShopReviews(shopId)
        .then((result) => {
          setReviews(result.reviews)
          setComputed(result.summary)
          setError(result.error)
          setIsLoading(false)
        })
        .catch(() => {
          setReviews([])
          setComputed(null)
          setError('Could not load reviews')
          setIsLoading(false)
        })
    },
    [enabled, shopId],
  )

  useEffect(() => {
    void load()
  }, [load])

  useAutoRefresh(shopId && enabled ? [INVALIDATION_TOPICS.commerceReviews] : null, () => {
    void load(true)
  })

  const summary = useMemo(() => {
    if (!computed) {
      return mergeReviewSummary(
        {
          averageRating: stored?.averageRating,
          totalReviews: stored?.totalReviews,
        },
        { averageRating: null, totalReviews: 0, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } },
      )
    }

    return mergeReviewSummary(
      {
        averageRating: stored?.averageRating,
        totalReviews: stored?.totalReviews,
      },
      computed,
    )
  }, [computed, stored?.averageRating, stored?.totalReviews])

  return { reviews, summary, isLoading, error }
}
