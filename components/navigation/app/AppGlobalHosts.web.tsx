import { lazy, Suspense } from 'react'

import { IdleMount } from '~/components/IdleMount'

const DeferredAppHosts = lazy(() => import('./DeferredAppHosts'))

export function AppGlobalHosts() {
  return (
    <IdleMount timeoutMs={1200}>
      <Suspense fallback={null}>
        <DeferredAppHosts />
      </Suspense>
    </IdleMount>
  )
}
