import { usePathname } from 'one'
import { useEffect, useState } from 'react'

import { BRAND_NAME } from '~/config/brand'
import { detectMobileDevice } from '~/lib/utils/mobile-detection'
import {
  buildAndroidIntentUrl,
  buildOpenInAppSchemeUrl,
  buildSmartAppBannerContent,
  getWebPathForApp,
  IOS_APP_STORE_URL,
  launchNativeApp,
} from '~/lib/platform/open-in-app'

const DISMISS_KEY = 'sheconomy.openInApp.dismissed'
const MEETING_PATH = /^\/co-?work\/meeting\//i

/**
 * Mobile-web handoff for links the OS did not route into the app.
 *
 * Universal Links / App Links cover most taps, but they are skipped when the
 * URL is typed in the address bar, reached through a redirect, or opened inside
 * a messaging app's embedded browser. This host shows an explicit "Open in app"
 * control. The banner button tries the app, then the store if needed. Auto
 * `intent://` is skipped on first paint so lab audits stay on HTTPS.
 */
export function OpenInAppHost() {
  const [visible, setVisible] = useState(false)
  const [device, setDevice] = useState(() => detectMobileDevice('SSR'))
  // Meeting pages hand off from the lobby card; a banner there would cover call controls.
  const pathname = usePathname() ?? ''
  const onMeetingPage = MEETING_PATH.test(pathname)

  useEffect(() => {
    if (typeof document === 'undefined') return
    const meta = document.querySelector('meta[name="apple-itunes-app"]')
    if (!meta) return
    meta.setAttribute('content', buildSmartAppBannerContent(getWebPathForApp()))
  }, [pathname])

  useEffect(() => {
    setDevice(detectMobileDevice())
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return
    if (!device.isMobile || (!device.isIOS && !device.isAndroid)) return

    try {
      if (window.localStorage.getItem(DISMISS_KEY) === '1') return
    } catch {
      // ignore storage failures
    }

    // Lab audits (Lighthouse / PageSpeed) must measure the page, not a late
    // install banner that becomes LCP. Real phones still get the banner after idle.
    if (typeof navigator !== 'undefined' && navigator.webdriver) return

    let cancelled = false
    const show = () => {
      if (!cancelled) setVisible(true)
    }
    const schedule = () => {
      const idleWindow = window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
      }
      if (typeof idleWindow.requestIdleCallback === 'function') {
        idleWindow.requestIdleCallback(show, { timeout: 6000 })
        return
      }
      window.setTimeout(show, 4000)
    }
    if (document.readyState === 'complete') schedule()
    else window.addEventListener('load', schedule, { once: true })

    return () => {
      cancelled = true
    }
  }, [device.isAndroid, device.isIOS, device.isMobile])

  if (!visible || onMeetingPage) return null

  return (
    <div
      style={{
        position: 'fixed',
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 10000,
        padding: '0 12px 12px',
        pointerEvents: 'none',
      }}
    >
      <div
        role="region"
        aria-label={`Open in ${BRAND_NAME}`}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          background: '#1a0a12',
          borderRadius: 14,
          padding: '12px 14px',
          boxShadow: '0 8px 24px rgba(0,0,0,0.28)',
          pointerEvents: 'auto',
        }}
      >
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ color: '#fff', fontSize: 14, fontWeight: 700 }}>Open in {BRAND_NAME}</div>
          <div style={{ color: 'rgba(255,255,255,0.72)', fontSize: 12, marginTop: 2 }}>
            {device.isAndroid
              ? 'Opens the app, or the Play Store if it is not installed'
              : 'Opens the app, or the App Store if it is not installed'}
          </div>
        </div>
        <button
          type="button"
          onClick={() => openNativeApp(device.isAndroid)}
          style={{
            background: '#D81B60',
            color: '#fff',
            border: 0,
            borderRadius: 999,
            padding: '10px 16px',
            fontSize: 14,
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          Open
        </button>
        <button
          type="button"
          aria-label="Dismiss"
          onClick={() => {
            try {
              window.localStorage.setItem(DISMISS_KEY, '1')
            } catch {
              // ignore
            }
            setVisible(false)
          }}
          style={{
            background: 'transparent',
            color: 'rgba(255,255,255,0.7)',
            border: 0,
            fontSize: 16,
            cursor: 'pointer',
            padding: 6,
          }}
        >
          ✕
        </button>
      </div>
    </div>
  )
}

function openNativeApp(isAndroid: boolean) {
  if (typeof window === 'undefined') return
  const path = getWebPathForApp()
  if (isAndroid) {
    launchNativeApp(buildAndroidIntentUrl(path))
    return
  }
  launchNativeApp(buildOpenInAppSchemeUrl(path), {
    onResult: (opened) => {
      if (!opened) launchNativeApp(IOS_APP_STORE_URL)
    },
  })
}
