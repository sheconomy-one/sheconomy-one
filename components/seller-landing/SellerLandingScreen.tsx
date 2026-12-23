import { useLocalSearchParams } from 'one'
import { useCallback, useEffect, useState } from 'react'
import { Platform } from 'react-native'

import { FullWidthLayout } from '~/components/layout/FullWidthLayout'
import { DeferredSellerApplicationForm } from '~/components/seller-landing/DeferredSellerApplicationForm'
import {
  SELLER_APPLICATION_FORM_ID,
  sellerApplyRequested,
  startSellerApplicationFormScroll,
} from '~/components/seller-landing/seller-application-form'
import { BenefitsSection } from '~/components/seller-landing/sections/BenefitsSection'
import { CallToActionSection } from '~/components/seller-landing/sections/CallToActionSection'
import { EligibilitySection } from '~/components/seller-landing/sections/EligibilitySection'
import { FAQSection } from '~/components/seller-landing/sections/FAQSection'
import { HeroSection } from '~/components/seller-landing/sections/HeroSection'
import { HowItWorksSection } from '~/components/seller-landing/sections/HowItWorksSection'
import { IntroductionSection } from '~/components/seller-landing/sections/IntroductionSection'
import { ReadyToSellSection } from '~/components/seller-landing/sections/ReadyToSellSection'
import { TestimonialsSection } from '~/components/seller-landing/sections/TestimonialsSection'
import { TrustSection } from '~/components/seller-landing/sections/TrustSection'
import { YStack } from '~/components/ui/chrome'

function readApplyParam(applyParam?: string | string[]) {
  const apply = Array.isArray(applyParam) ? applyParam[0] : applyParam
  return apply === '1'
}

function readApplyIntent(applyParam?: string | string[]) {
  if (readApplyParam(applyParam)) return true
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return sellerApplyRequested(window.location.search, window.location.hash)
  }
  return false
}

export function SellerLandingScreen() {
  const params = useLocalSearchParams<{ apply?: string | string[] }>()
  const [openForm, setOpenForm] = useState(() => readApplyParam(params.apply))
  const [applyIntent, setApplyIntent] = useState(() => readApplyParam(params.apply))
  const [scrollNonce, setScrollNonce] = useState(0)

  const requestFormScroll = useCallback(() => {
    setOpenForm(true)
    setScrollNonce((value) => value + 1)
    startSellerApplicationFormScroll()
  }, [])

  useEffect(() => {
    const syncIntent = () => setApplyIntent(readApplyIntent(params.apply))
    syncIntent()
    if (Platform.OS !== 'web' || typeof window === 'undefined') return
    window.addEventListener('popstate', syncIntent)
    window.addEventListener('hashchange', syncIntent)
    return () => {
      window.removeEventListener('popstate', syncIntent)
      window.removeEventListener('hashchange', syncIntent)
    }
  }, [params.apply])

  useEffect(() => {
    if (applyIntent) setOpenForm(true)
  }, [applyIntent])

  useEffect(() => {
    if (!openForm && !applyIntent) return
    if (!openForm) setOpenForm(true)

    startSellerApplicationFormScroll()
  }, [applyIntent, openForm, scrollNonce])

  return (
    <FullWidthLayout scroll>
      <YStack>
        <HeroSection onScrollToForm={requestFormScroll} />
        <IntroductionSection />
        <BenefitsSection />
        <ReadyToSellSection onScrollToForm={requestFormScroll} />
        <EligibilitySection />
        <HowItWorksSection onScrollToForm={requestFormScroll} />
        <TestimonialsSection />
        <TrustSection />
        <CallToActionSection onScrollToForm={requestFormScroll} />
        <FAQSection />
        {Platform.OS === 'web' ? (
          <div
            id={SELLER_APPLICATION_FORM_ID}
            data-seller-application-form="true"
            style={{ width: '100%' }}
          >
            <DeferredSellerApplicationForm forceMount={openForm} />
          </div>
        ) : (
          <YStack nativeID={SELLER_APPLICATION_FORM_ID} width="100%">
            <DeferredSellerApplicationForm forceMount={openForm} />
          </YStack>
        )}
      </YStack>
    </FullWidthLayout>
  )
}
