import { useCallback, useEffect, useState } from 'react'

import {
  fetchProfileDetails,
  type ProfileDetails,
} from '~/community/lib/profile-details'
import { INVALIDATION_TOPICS } from '~/lib/cache/invalidation'
import { useAutoRefresh } from '~/lib/cache/useAutoRefresh'

export function useProfileDetails(userId: string | null | undefined) {
  const [details, setDetails] = useState<ProfileDetails | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async (silent = false) => {
    if (!userId) {
      setDetails(null)
      setError(null)
      setIsLoading(false)
      return
    }

    if (!silent) setIsLoading(true)
    setError(null)

    try {
      const { data, error: fetchError } = await fetchProfileDetails(userId)
      if (data) setDetails(data)
      setError(fetchError)
    } catch {
      setError('Could not load profile details')
    } finally {
      setIsLoading(false)
    }
  }, [userId])

  useEffect(() => {
    void load()
  }, [load])

  useAutoRefresh(
    userId ? [INVALIDATION_TOPICS.communityProfileDetails] : null,
    () => {
      void load(true)
    },
  )

  return {
    details,
    isLoading,
    error,
    refresh: load,
  }
}
