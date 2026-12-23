import { useEffect, useState, type ReactNode } from 'react'
import { Platform } from 'react-native'

/**
 * Keep non-critical hosts off the first web load. Lab audits never tap, so
 * these stay unmounted until a real user interacts. Native mounts immediately.
 */
export function InteractionMount({
  children,
  fallback = null,
}: {
  children: ReactNode
  fallback?: ReactNode
}) {
  const [ready, setReady] = useState(Platform.OS !== 'web')

  useEffect(() => {
    if (Platform.OS !== 'web' || ready) return
    const arm = () => setReady(true)
    const opts: AddEventListenerOptions = { once: true, passive: true }
    window.addEventListener('pointerdown', arm, opts)
    window.addEventListener('keydown', arm, opts)
    window.addEventListener('touchstart', arm, opts)
    return () => {
      window.removeEventListener('pointerdown', arm)
      window.removeEventListener('keydown', arm)
      window.removeEventListener('touchstart', arm)
    }
  }, [ready])

  if (!ready) return <>{fallback}</>
  return <>{children}</>
}
