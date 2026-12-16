import { lazy, Suspense, useEffect, useState } from 'react'

const DeferredAppHosts = lazy(() =>
  import('./DeferredAppHosts').then((module) => ({ default: module.default })),
)

export function AppGlobalHosts() {
  const [enabled, setEnabled] = useState(false)

  useEffect(() => {
    if (typeof window === 'undefined') return

    let idleId: number | undefined
    const timer = window.setTimeout(() => setEnabled(true), 1200)

    if ('requestIdleCallback' in window) {
      idleId = (
        window as typeof window & {
          requestIdleCallback: (callback: () => void) => number
        }
      ).requestIdleCallback(() => setEnabled(true))
    }

    return () => {
      window.clearTimeout(timer)
      if (idleId !== undefined && 'cancelIdleCallback' in window) {
        (
          window as typeof window & {
            cancelIdleCallback: (id: number) => void
          }
        ).cancelIdleCallback(idleId)
      }
    }
  }, [])

  if (!enabled) return null
  return (
    <Suspense fallback={null}>
      <DeferredAppHosts />
    </Suspense>
  )
}
