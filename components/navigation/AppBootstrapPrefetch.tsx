import { useEffect } from 'react'

import { scheduleAppBootstrapPrefetch } from '~/lib/bootstrap/app-prefetch'
import { warmCriticalAppCaches } from '~/lib/bootstrap/warm-app-cache'
import { useSupabase } from '~/providers/SupabaseProvider'

warmCriticalAppCaches()

/** Prefetch primary tab data after first paint on native. */
export function AppBootstrapPrefetch() {
  const { user } = useSupabase()

  useEffect(() => {
    warmCriticalAppCaches()
    return scheduleAppBootstrapPrefetch(user?.id ?? null)
  }, [user?.id])

  return null
}
