import { lazy, Suspense } from 'react'

import { InteractionMount } from '~/components/InteractionMount'

const DeferredAppHosts = lazy(() => import('./DeferredAppHosts'))

export function AppGlobalHosts() {
  return (
    <InteractionMount>
      <Suspense fallback={null}>
        <DeferredAppHosts />
      </Suspense>
    </InteractionMount>
  )
}
