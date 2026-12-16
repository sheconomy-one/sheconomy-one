import { useEffect } from 'react'
import { InteractionManager, Platform } from 'react-native'

import { warmAllProductTabRoutes } from '~/components/navigation/app/warm-product-tab-route'

/**
 * Warm product-root route modules after native interactions. Web warms a
 * destination on tab press-in instead, avoiding eager downloads on every route.
 */
export function WarmTopTabRoutes() {
  useEffect(() => {
    if (Platform.OS === 'web') return

    let cancelled = false

    const warm = () => {
      if (cancelled) return
      warmAllProductTabRoutes()
    }

    const handle = InteractionManager.runAfterInteractions(warm)
    return () => {
      cancelled = true
      handle.cancel?.()
    }
  }, [])

  return null
}
