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

    if (Platform.OS === 'web') {
      warm()
      return () => {
        cancelled = true
      }
    }

    const handle = InteractionManager.runAfterInteractions(warm)
    return () => {
      cancelled = true
      handle.cancel?.()
    }
  }, [])

  return null
}
