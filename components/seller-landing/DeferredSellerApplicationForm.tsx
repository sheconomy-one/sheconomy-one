import { lazy, Suspense } from 'react'

import { ViewportMount } from '~/components/ViewportMount'
import { YStack } from '~/components/ui/chrome'

const SellerApplicationForm = lazy(() =>
  import('~/components/seller-landing/SellerApplicationForm').then((module) => ({
    default: module.SellerApplicationForm,
  })),
)

/** Code-split the application form so the landing hero is not blocked on PhoneInput. */
export function DeferredSellerApplicationForm({ forceMount = false }: { forceMount?: boolean }) {
  return (
    <ViewportMount minHeight={720} fallback={<YStack minHeight={720} />} forceMount={forceMount}>
      <YStack minHeight={720}>
        <Suspense fallback={<YStack minHeight={720} />}>
          <SellerApplicationForm />
        </Suspense>
      </YStack>
    </ViewportMount>
  )
}
