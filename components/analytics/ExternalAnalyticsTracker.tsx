import { usePathname } from 'one'
import { useEffect, useRef } from 'react'
import { Platform } from 'react-native'
import { Analytics as VercelAnalytics } from '@vercel/analytics/react'
import { SpeedInsights as VercelSpeedInsights } from '@vercel/speed-insights/react'

import { useAdPreferences } from '~/community/hooks/useAdPreferences'
import { trackExternalPageView } from '~/lib/analytics'
import { EXTERNAL_ANALYTICS_ENABLED } from '~/lib/analytics/config'

/**
 * Tracks SPA route changes across GTM / GA4 / Meta Pixel / Clarity and mounts
 * Vercel Analytics + Speed Insights on web. On native, Clarity handles screens.
 */
export function ExternalAnalyticsTracker() {
  const pathname = usePathname()
  const { preferences, isLoading } = useAdPreferences()
  const lastPathRef = useRef<string | null>(null)
  const hasConsent = preferences.externalAnalytics === true

  useEffect(() => {
    if (!EXTERNAL_ANALYTICS_ENABLED) return
    // GA4 page views run on every web page; native Clarity still waits for consent.
    if (Platform.OS !== 'web' && (isLoading || !hasConsent)) return
    if (!pathname) return
    const key = `${pathname}|${hasConsent ? 1 : 0}`
    if (lastPathRef.current === key) return
    const consentedLater = lastPathRef.current === `${pathname}|0`
    lastPathRef.current = key
    trackExternalPageView(pathname, undefined, consentedLater)
  }, [hasConsent, isLoading, pathname])

  if (
    Platform.OS !== 'web' ||
    !EXTERNAL_ANALYTICS_ENABLED ||
    isLoading ||
    !hasConsent
  ) {
    return null
  }

  return (
    <>
      <VercelAnalytics />
      <VercelSpeedInsights />
    </>
  )
}
