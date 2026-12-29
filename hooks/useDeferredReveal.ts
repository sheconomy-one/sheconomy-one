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
  const [revealed, setRevealed] = useState(false)
  const [placeholder, setPlaceholder] = useState<HTMLElement | null>(null)

  useEffect(() => {
    if (!active || revealed || Platform.OS !== 'web' || !placeholder) return
    if (!shouldSkipBackgroundPrefetch() || typeof IntersectionObserver === 'undefined') {
      return scheduleIdle(() => setRevealed(true), 600)
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setRevealed(true)
      },
      { rootMargin: '480px' },
    )
    observer.observe(placeholder)
    return () => observer.disconnect()
  }, [active, placeholder, revealed])

  return { revealed, placeholderRef: setPlaceholder }
}
