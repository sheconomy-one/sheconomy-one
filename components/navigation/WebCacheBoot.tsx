import { useEffect } from 'react'

import { scheduleAppBootstrapPrefetch } from '~/lib/bootstrap/app-prefetch'
import { warmCriticalAppCaches } from '~/lib/bootstrap/warm-app-cache'
import { markWebAppHydrated } from '~/lib/cache/web-hydrate'
import { clearStaleChunkReloadGuard } from '~/lib/platform/recover-stale-chunk'
import { useSupabase } from '~/providers/SupabaseProvider'

warmCriticalAppCaches()

/**
 * Always-on web boot: first client paint has committed, so later tab mounts
 * can reuse cache. Prefetch starts here instead of waiting for deferred hosts.
 */
export function WebCacheBoot() {
  const { user } = useSupabase()

  useEffect(() => {
    markWebAppHydrated()
    // Keep the reload guard through hydrate so a failed chunk cannot loop.
    const timer = setTimeout(() => clearStaleChunkReloadGuard(), 30_000)
    const stopPrefetch = scheduleAppBootstrapPrefetch(user?.id ?? null)
    return () => {
      clearTimeout(timer)
      stopPrefetch()
    }
  }, [user?.id])

  return null
}
