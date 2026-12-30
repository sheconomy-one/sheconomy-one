import { useEffect, useState } from 'react'
import { Platform } from 'react-native'

import { shouldSkipBackgroundPrefetch } from '~/lib/connectivity/network-quality'
import { scheduleIdle } from '~/lib/schedule-idle'

/**
 * Web: reveal the remaining cards of a grid after first paint, or once the
 * placeholder nears the viewport on slow connections. Cards then join the same
 * grid, so rows stay full and the grid keeps its real height.
 */
export function useDeferredReveal(active: boolean) {
  // Native never deferred rows — start revealed so grids cannot sit half-blank.
  const [revealed, setRevealed] = useState(!active || Platform.OS !== 'web')
  const [placeholder, setPlaceholder] = useState<HTMLElement | null>(null)

  useEffect(() => {
    if (!active) {
      setRevealed(true)
      return
    }
    if (revealed || Platform.OS !== 'web') return

    // Paint the rest even if the placeholder ref never attaches.
    const fallback = scheduleIdle(() => setRevealed(true), 180)

    if (!placeholder) return fallback
    if (!shouldSkipBackgroundPrefetch() || typeof IntersectionObserver === 'undefined') {
      return fallback
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setRevealed(true)
      },
      { rootMargin: '480px' },
    )
    observer.observe(placeholder)
    return () => {
      fallback()
      observer.disconnect()
    }
  }, [active, placeholder, revealed])

  return { revealed, placeholderRef: setPlaceholder }
}
