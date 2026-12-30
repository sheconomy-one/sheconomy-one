import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Platform } from 'react-native'

import {
  fetchListingReviews,
  mergeReviewSummary,
  type PublicReview,
  type ReviewSummary,
} from '~/commerce/lib/reviews'
import { scheduleIdle } from '~/lib/schedule-idle'
import { INVALIDATION_TOPICS } from '~/lib/cache/invalidation'
import { useAutoRefresh } from '~/lib/cache/useAutoRefresh'

export function useListingReviews(
  listingId?: string,
  stored?: { averageRating?: number | null; totalReviews?: number | null },
) {
  const [reviews, setReviews] = useState<PublicReview[]>([])
  const [computed, setComputed] = useState<ReviewSummary | null>(null)
  // Start true so SSR and the first client paint both wait for reviews.
  const [isLoading, setIsLoading] = useState(Boolean(listingId))
  const [error, setError] = useState<string | null>(null)
  const hasReviewsRef = useRef(false)
  hasReviewsRef.current = reviews.length > 0

  const load = useCallback(
    (silent = false) => {
      if (!listingId) {
        setReviews([])
        setComputed(null)
        setIsLoading(false)
        return Promise.resolve()
      }
      const limit = Platform.OS === 'web' ? 12 : 6
      if (!silent || !hasReviewsRef.current) setIsLoading(true)
      setError(null)
      return fetchListingReviews(listingId, limit)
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
    [listingId],
  )

  useEffect(() => {
    if (!listingId) {
      setReviews([])
      setComputed(null)
      setIsLoading(false)
      return
    }

    let active = true
    const run = () => {
      if (!active) return
      void load()
    }
    const cancelIdle = Platform.OS === 'web' ? scheduleIdle(run, 2200) : (run(), () => {})
    return () => {
      active = false
      cancelIdle()
    }
  }, [listingId, load])

  useAutoRefresh(listingId ? [INVALIDATION_TOPICS.commerceReviews] : null, () => {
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
