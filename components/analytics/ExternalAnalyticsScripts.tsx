import { useEffect, useSyncExternalStore } from 'react'
import { Platform } from 'react-native'

import {
  getAdPreferencesSnapshot,
  subscribeToAdPreferences,
} from '~/community/lib/ad-preferences'
import {
  ANALYTICS_CONFIG,
  EXTERNAL_ANALYTICS_ENABLED,
  GOOGLE_TAG_MANAGER_ENABLED,
  googleConsentState,
} from '~/lib/analytics/config'

function getExternalAnalyticsConsent() {
  return getAdPreferencesSnapshot().externalAnalytics
}

function useExternalAnalyticsConsent() {
  return useSyncExternalStore(
    subscribeToAdPreferences,
    getExternalAnalyticsConsent,
    () => false,
  )
}

/**
 * Correct GA4 bootstrap. A `G-` measurement ID must load `gtag/js`, never `gtm.js`.
 * `config` records the landing page view right away.
 */
export function ga4BootstrapScript(measurementId: string): string {
  return `
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
window.gtag = gtag;
gtag('consent', 'default', ${JSON.stringify(googleConsentState(false))});
gtag('js', new Date());
window.__sheGa4LandingPath = window.location.pathname;
gtag('config', '${measurementId}');
`
}

function consentedAnalyticsScripts(): string[] {
  const { googleTagManagerId, metaPixelId, clarityProjectId } = ANALYTICS_CONFIG
  return [
    ...(GOOGLE_TAG_MANAGER_ENABLED
      ? [
          `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','${googleTagManagerId}');`,
        ]
      : []),
    `
!function(f,b,e,v,n,t,s)
{if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};
if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];
s.parentNode.insertBefore(t,s)}(window, document,'script',
'https://connect.facebook.net/en_US/fbevents.js');
fbq('init', '${metaPixelId}');
`,
    `
(function(c,l,a,r,i,t,y){
  c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
  t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
  y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
})(window, document, "clarity", "script", "${clarityProjectId}");
`,
  ]
}

/**
 * Injects GA4 on every production web page. Ad signals, Google Tag Manager,
 * Meta Pixel, and Microsoft Clarity stay behind the ads/analytics preference.
 * Native platforms use dedicated SDKs via `lib/analytics/external.ts`.
 */
export function ExternalAnalyticsScripts() {
  const hasConsent = useExternalAnalyticsConsent()

  useEffect(() => {
    if (Platform.OS !== 'web' || !EXTERNAL_ANALYTICS_ENABLED) return
    if (typeof window.gtag !== 'function') {
      // Client-only renders never execute inline JSX scripts.
      const bootstrap = document.createElement('script')
      bootstrap.text = ga4BootstrapScript(ANALYTICS_CONFIG.googleAnalyticsId)
      document.head.appendChild(bootstrap)
      const src = `https://www.googletagmanager.com/gtag/js?id=${ANALYTICS_CONFIG.googleAnalyticsId}`
      if (!document.querySelector(`script[src="${src}"]`)) {
        const loader = document.createElement('script')
        loader.async = true
        loader.src = src
        document.head.appendChild(loader)
      }
    }
    window.gtag?.('consent', 'update', googleConsentState(hasConsent))
    if (!hasConsent) return
    if (document.querySelector('script[data-she-consented-analytics]')) return
    // JSX <script> tags added after hydration are never executed by the browser.
    for (const source of consentedAnalyticsScripts()) {
      const script = document.createElement('script')
      script.setAttribute('data-she-consented-analytics', '')
      script.text = source
      document.head.appendChild(script)
    }
  }, [hasConsent])

  if (Platform.OS !== 'web' || !EXTERNAL_ANALYTICS_ENABLED) return null

  const { googleAnalyticsId } = ANALYTICS_CONFIG

  return (
    <>
      <script async src={`https://www.googletagmanager.com/gtag/js?id=${googleAnalyticsId}`} />
      <script
        dangerouslySetInnerHTML={{
          __html: ga4BootstrapScript(googleAnalyticsId),
        }}
      />
    </>
  )
}
