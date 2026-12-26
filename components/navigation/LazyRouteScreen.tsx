import { lazy, Suspense, type ComponentType } from 'react'

import { SoftLoadFallback } from '~/components/brand/SoftLoadFallback'
import { recoverStaleChunk } from '~/lib/platform/recover-stale-chunk'

/** Code-split a route screen so guest gates do not download the signed-in tree. */
export function lazyRouteScreen<P extends object>(
  loader: () => Promise<{ default: ComponentType<P> }>,
) {
  const Screen = lazy(() =>
    loader().catch((error) => {
      recoverStaleChunk(error)
      throw error
    }),
  )
  return function LazyRouteScreen(props: P) {
    return (
      <Suspense fallback={<SoftLoadFallback />}>
        <Screen {...props} />
      </Suspense>
    )
  }
}
