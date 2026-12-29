/**
 * Analytics identifiers ported from the legacy SHEconomy web application.
 *
 * All public IDs can be overridden per environment. External analytics is
 * enabled in production, or explicitly in development with
 * EXPO_PUBLIC_ENABLE_EXTERNAL_ANALYTICS=true.
 */
export const ANALYTICS_CONFIG = {
  googleTagManagerId:
    process.env.EXPO_PUBLIC_GOOGLE_TAG_MANAGER_ID?.trim() || 'GTM-5Q46HTDR',
  googleAnalyticsId:
    process.env.EXPO_PUBLIC_GOOGLE_ANALYTICS_ID?.trim() || 'G-ZQWD6CCEPY',
  metaPixelId: process.env.EXPO_PUBLIC_META_PIXEL_ID?.trim() || '871397487664970',
  clarityProjectId:
    process.env.EXPO_PUBLIC_CLARITY_PROJECT_ID?.trim() || 'vgpk0whxnd',
} as const

export const EXTERNAL_ANALYTICS_ENABLED =
  process.env.NODE_ENV === 'production' ||
  process.env.EXPO_PUBLIC_ENABLE_EXTERNAL_ANALYTICS === 'true'

/**
 * The default GA4 stream has enhanced measurement "page changes based on
 * browser history events" enabled, so manual SPA page views would double count.
 */
export const GA4_TRACKS_HISTORY =
  process.env.EXPO_PUBLIC_GA4_MANUAL_PAGE_VIEWS === 'true'
    ? false
    : process.env.EXPO_PUBLIC_GA4_MANUAL_PAGE_VIEWS === 'false' ||
      ANALYTICS_CONFIG.googleAnalyticsId === 'G-ZQWD6CCEPY'

/**
 * The legacy container installs the same GA4 tag a second time and only
 * targets old storefront URLs. Load GTM only when an environment opts in.
 */
export const GOOGLE_TAG_MANAGER_ENABLED =
  process.env.EXPO_PUBLIC_ENABLE_GOOGLE_TAG_MANAGER === 'true' ||
  (Boolean(process.env.EXPO_PUBLIC_GOOGLE_TAG_MANAGER_ID?.trim()) &&
    process.env.EXPO_PUBLIC_ENABLE_GOOGLE_TAG_MANAGER !== 'false')

/** Google Consent Mode v2: site analytics on, ads signals follow the privacy toggle. */
export function googleConsentState(adsAllowed: boolean) {
  const ads = adsAllowed ? 'granted' : 'denied'
  return {
    analytics_storage: 'granted',
    ad_storage: ads,
    ad_user_data: ads,
    ad_personalization: ads,
  }
}
