import { useEffect, useState, type ComponentType } from 'react'

import { SoftLoadFallback } from '~/components/brand/SoftLoadFallback'
import { recoverStaleChunkAfterRetry } from '~/lib/platform/recover-stale-chunk'

const resolvedScreens = new WeakMap<
  () => Promise<{ default: ComponentType<any> }>,
  ComponentType<any>
>()
const pendingLoads = new WeakMap<
  () => Promise<{ default: ComponentType<any> }>,
  Promise<ComponentType<any>>
>()

function loadRouteScreen<P extends object>(
  loader: () => Promise<{ default: ComponentType<P> }>,
): Promise<ComponentType<P>> {
  const cached = resolvedScreens.get(loader) as ComponentType<P> | undefined
  if (cached) return Promise.resolve(cached)

  const inflight = pendingLoads.get(loader) as Promise<ComponentType<P>> | undefined
  if (inflight) return inflight

  const pending = loader()
    .then((module) => {
      resolvedScreens.set(loader, module.default)
      pendingLoads.delete(loader)
      return module.default
    })
    .catch(async (error) => {
      pendingLoads.delete(loader)
      try {
        const module = await loader()
        resolvedScreens.set(loader, module.default)
        return module.default
      } catch {
        await recoverStaleChunkAfterRetry(error)
        throw error
      }
    })

  pendingLoads.set(loader, pending as Promise<ComponentType<any>>)
  return pending
}

/** Start downloading a code-split route before the user taps the tab. */
export function preloadLazyRouteScreen<P extends object>(
  loader: () => Promise<{ default: ComponentType<P> }>,
): void {
  void loadRouteScreen(loader).catch(() => {})
}

/** Code-split a route screen so guest gates do not download the signed-in tree. */
export function lazyRouteScreen<P extends object>(
  loader: () => Promise<{ default: ComponentType<P> }>,
) {
  // Kick the chunk as soon as the route module evaluates so the first tab
  // paint is not waiting on a useEffect after SoftLoadFallback.
  void loadRouteScreen(loader).catch(() => {})

  return function LazyRouteScreen(props: P) {
    const cached = resolvedScreens.get(loader) as ComponentType<P> | undefined
    const [Screen, setScreen] = useState<ComponentType<P> | null>(() => cached ?? null)
    const [failed, setFailed] = useState(false)

    useEffect(() => {
      if (Screen) return
      let cancelled = false
      void loadRouteScreen(loader)
        .then((component) => {
          if (!cancelled) setScreen(() => component)
        })
        .catch(() => {
          if (!cancelled) setFailed(true)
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
