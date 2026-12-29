import { useEffect, useState, type ComponentType } from 'react'

import { SoftLoadFallback } from '~/components/brand/SoftLoadFallback'
import { recoverStaleChunkAfterRetry } from '~/lib/platform/recover-stale-chunk'

const resolvedScreens = new WeakMap<
  () => Promise<{ default: ComponentType<any> }>,
  ComponentType<any>
>()

/** Code-split a route screen so guest gates do not download the signed-in tree. */
export function lazyRouteScreen<P extends object>(
  loader: () => Promise<{ default: ComponentType<P> }>,
) {
  return function LazyRouteScreen(props: P) {
    const cached = resolvedScreens.get(loader) as ComponentType<P> | undefined
    const [Screen, setScreen] = useState<ComponentType<P> | null>(() => cached ?? null)
    const [failed, setFailed] = useState(false)

    useEffect(() => {
      if (Screen) return
      let cancelled = false
      void loader()
        .then((module) => {
          resolvedScreens.set(loader, module.default)
          if (!cancelled) setScreen(() => module.default)
        })
        .catch(async (error) => {
          try {
            const module = await loader()
            resolvedScreens.set(loader, module.default)
            if (!cancelled) setScreen(() => module.default)
            return
          } catch {
            await recoverStaleChunkAfterRetry(error)
            if (!cancelled) setFailed(true)
          }
        })
      return () => {
        cancelled = true
      }
    }, [Screen])

    if (failed && !Screen) return <SoftLoadFallback />
    if (!Screen) return <SoftLoadFallback />
    return <Screen {...props} />
  }
}
