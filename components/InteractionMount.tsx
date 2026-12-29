import { useEffect, useState, type ReactNode } from 'react'
import { Platform } from 'react-native'

import { scheduleIdle } from '~/lib/schedule-idle'

/**
 * Keep non-critical hosts off the first web paint. They mount on the first
 * interaction or once the page has been idle for `idleMs`, so a visitor's first
 * tap never waits on a lazy host. Native mounts immediately.
 */
export function InteractionMount({
  children,
  fallback = null,
  idleMs = 3000,
  immediate = false,
}: {
  children: ReactNode
  fallback?: ReactNode
  idleMs?: number
  /** Mount now and stay mounted, so toggling this never remounts children. */
  immediate?: boolean
}) {
  const [ready, setReady] = useState(Platform.OS !== 'web' || immediate)
  if (immediate && !ready) setReady(true)

  useEffect(() => {
    if (Platform.OS !== 'web' || ready) return
    const arm = () => setReady(true)
    const opts: AddEventListenerOptions = { once: true, passive: true }
    window.addEventListener('pointerdown', arm, opts)
    window.addEventListener('keydown', arm, opts)
    window.addEventListener('touchstart', arm, opts)
    const cancelIdle = scheduleIdle(arm, idleMs)
    return () => {
      cancelIdle()
      window.removeEventListener('pointerdown', arm)
      window.removeEventListener('keydown', arm)
      window.removeEventListener('touchstart', arm)
    }
  }, [idleMs, ready])

  if (!ready && !immediate) return <>{fallback}</>
  return <>{children}</>
}
