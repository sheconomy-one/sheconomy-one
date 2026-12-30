import { useEffect } from 'react'
import { InteractionManager, Platform } from 'react-native'

import { warmAllProductTabRoutes } from '~/components/navigation/app/warm-product-tab-route'

/**
 * Warm product-root route modules after first paint so the next tab tap
 * does not wait on a chunk download or a cold loader.
 */
export function WarmTopTabRoutes() {
  useEffect(() => {
    let cancelled = false

    const warm = () => {
      if (cancelled) return
      warmAllProductTabRoutes()
    }

    // Warm immediately on every platform so the next tab tap is not waiting
    // on InteractionManager or a first-hover prefetch.
    warm()
    const handle =
      Platform.OS === 'web' ? null : InteractionManager.runAfterInteractions(warm)
    return () => {
      cancelled = true
      handle?.cancel?.()
    }
  }, [])

  return null
}
