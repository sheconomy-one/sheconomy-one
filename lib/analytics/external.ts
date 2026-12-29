/**
 * Cross-platform analytics (web + iOS + Android).
 * Web uses gtag/Meta/Clarity browser APIs; native uses RN Clarity via dynamic import
 * so web/SSR never loads `@microsoft/react-native-clarity`.
 */
import { Platform } from 'react-native'

import { hasExternalAnalyticsConsent } from '~/community/lib/ad-preferences'
import {
  ANALYTICS_CONFIG,
  EXTERNAL_ANALYTICS_ENABLED,
  GA4_TRACKS_HISTORY,
  googleConsentState,
} from '~/lib/analytics/config'
import {
  compactAnalyticsProperties,
  sanitizeAnalyticsEventName,
  type AnalyticsProperties,
  type CommerceAnalyticsEvent,
  type CommerceAnalyticsItem,
} from '~/lib/analytics/types'

declare global {
  interface Window {
    dataLayer?: unknown[]
    gtag?: (...args: unknown[]) => void
    __sheGa4LandingPath?: string | null
    fbq?: (...args: unknown[]) => void
    clarity?: (...args: unknown[]) => void
  }
}

type ClarityModule = typeof import('@microsoft/react-native-clarity')

let clarityModule: ClarityModule | null = null
let clarityInitialized = false
let clarityLoading: Promise<ClarityModule | null> | null = null

function loadNativeClarity(): Promise<ClarityModule | null> {
  if (Platform.OS === 'web' || !hasExternalAnalyticsConsent()) return Promise.resolve(null)
  if (clarityModule) return Promise.resolve(clarityModule)
  if (clarityLoading) return clarityLoading

  clarityLoading = import('@microsoft/react-native-clarity')
    .then((mod) => {
      clarityModule = mod
      return mod
    })
    .catch((error) => {
      console.warn('[analytics] Clarity load failed', error)
      return null
    })
    .finally(() => {
      clarityLoading = null
    })

  return clarityLoading
}

function ensureNativeClarity(mod: ClarityModule) {
  if (
    !EXTERNAL_ANALYTICS_ENABLED ||
    !hasExternalAnalyticsConsent() ||
    clarityInitialized
  ) {
    return
  }
  try {
    mod.initialize(ANALYTICS_CONFIG.clarityProjectId)
    clarityInitialized = true
  } catch (error) {
    console.warn('[analytics] Clarity init failed', error)
  }
}

/** Inline scripts inserted after hydration never run, so install GA4 on demand. */
function ensureGa4() {
  if (typeof window.gtag === 'function') return
  const id = ANALYTICS_CONFIG.googleAnalyticsId
  const dataLayer = (window.dataLayer = window.dataLayer || [])
  window.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params -- gtag.js requires the Arguments object.
    dataLayer.push(arguments)
  }
  const src = `https://www.googletagmanager.com/gtag/js?id=${id}`
  if (!document.querySelector(`script[src="${src}"]`)) {
    const script = document.createElement('script')
    script.async = true
    script.src = src
    document.head.appendChild(script)
  }
  window.gtag('consent', 'default', googleConsentState(hasExternalAnalyticsConsent()))
  window.gtag('js', new Date())
  window.__sheGa4LandingPath = window.location.pathname
  window.gtag('config', id)
}

export function trackExternalPageView(path: string, title?: string, skipGa4 = false) {
  if (!EXTERNAL_ANALYTICS_ENABLED) return

  if (Platform.OS === 'web') {
    if (typeof window === 'undefined') return
    ensureGa4()
    const pageLocation = new URL(path, window.location.origin).toString()
    const payload = {
      page_location: pageLocation,
      page_path: path,
      page_title: title || document.title,
    }
    window.dataLayer?.push({ event: 'page_view', ...payload })
    const landing = window.__sheGa4LandingPath
    window.__sheGa4LandingPath = null
    const norm = (value: string) => value.replace(/\/+$/, '') || '/'
    const alreadySent = GA4_TRACKS_HISTORY || skipGa4 || (!!landing && norm(landing) === norm(path))
    if (!alreadySent) window.gtag?.('event', 'page_view', { ...payload, send_to: ANALYTICS_CONFIG.googleAnalyticsId })
    if (!hasExternalAnalyticsConsent()) return
    window.fbq?.('track', 'PageView')
    window.clarity?.('set', 'route', path)
    return
  }

  if (!hasExternalAnalyticsConsent()) return

  void loadNativeClarity().then((mod) => {
    if (!mod || !hasExternalAnalyticsConsent()) return
    ensureNativeClarity(mod)
    if (!hasExternalAnalyticsConsent()) return
    mod.setCurrentScreenName(title || path || 'home')
  })
}

export function trackAnalyticsEvent(
  name: string,
  properties: AnalyticsProperties = {},
) {
  if (!EXTERNAL_ANALYTICS_ENABLED) return

  const eventName = sanitizeAnalyticsEventName(name)
  if (!eventName) return
  const payload = compactAnalyticsProperties(properties)

  if (Platform.OS === 'web') {
    if (typeof window === 'undefined') return
    ensureGa4()
    window.dataLayer?.push({ event: eventName, ...payload })
    window.gtag?.('event', eventName, { ...payload, send_to: ANALYTICS_CONFIG.googleAnalyticsId })
    if (!hasExternalAnalyticsConsent()) return
    window.fbq?.('trackCustom', eventName, payload)
    window.clarity?.('event', eventName)
    return
  }

  if (!hasExternalAnalyticsConsent()) return

  void loadNativeClarity().then((mod) => {
    if (!mod || !hasExternalAnalyticsConsent()) return
    ensureNativeClarity(mod)
    if (!hasExternalAnalyticsConsent()) return
    void payload
    mod.sendCustomEvent(eventName)
  })
}

export function trackCommerceEvent(
  event: CommerceAnalyticsEvent,
  options: {
    currency?: string
    value?: number
    transactionId?: string
    items: CommerceAnalyticsItem[]
  },
) {
  const properties: AnalyticsProperties = {
    currency: options.currency ?? 'INR',
    value: options.value,
    transaction_id: options.transactionId,
    item_count: options.items.reduce((total, item) => total + (item.quantity ?? 1), 0),
  }

  if (!EXTERNAL_ANALYTICS_ENABLED) return

  if (Platform.OS === 'web') {
    if (typeof window === 'undefined') return
    ensureGa4()
    const items = options.items.map((item) => ({
      item_id: item.id,
      item_name: item.name,
      item_category: item.category,
      price: item.price,
      quantity: item.quantity ?? 1,
    }))
    const payload = { ...compactAnalyticsProperties(properties), items }

    window.dataLayer?.push({ event, ...payload })
    window.gtag?.('event', event, { ...payload, send_to: ANALYTICS_CONFIG.googleAnalyticsId })
    if (!hasExternalAnalyticsConsent()) return

    const metaEvent =
      event === 'view_item'
        ? 'ViewContent'
        : event === 'add_to_cart'
          ? 'AddToCart'
          : event === 'begin_checkout'
            ? 'InitiateCheckout'
            : 'Purchase'

    window.fbq?.('track', metaEvent, {
      content_ids: options.items.map((item) => item.id),
      content_name: options.items[0]?.name,
      content_type: 'product',
      currency: options.currency ?? 'INR',
      value: options.value,
    })
    window.clarity?.('event', event)
    return
  }

  trackAnalyticsEvent(event, properties)
}
