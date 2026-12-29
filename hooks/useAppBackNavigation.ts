import { Platform } from 'react-native'
import { startTransition, useCallback, useRef } from 'react'
import { useGlobalSearchParams, usePathname, useRouter } from 'one'
import type { Href } from 'one'

import { useAppLayout } from '~/hooks/useAppLayout'
import {
  getMobileBackFallback,
  isVendorConsoleHub,
  shouldShowMobileBack,
} from '~/lib/navigation/mobile-back'
import { navigateApp } from '~/lib/platform/navigate'
import { getSearchParam } from '~/lib/platform/url'
import { commerceRoutes, communityRoutes, routes, vendorRoutes } from '~/lib/routes'

/**
 * Shared back navigation for app chrome (web, iOS, and Android).
 * History when available; otherwise a sensible section fallback.
 */
export function useAppBackNavigation() {
  const pathname = usePathname()
  const router = useRouter()
  const { isDesktop } = useAppLayout()
  const showBack = shouldShowMobileBack(pathname)
  const params = useGlobalSearchParams() as Record<string, string | string[] | undefined>
  const onVendorSettings = pathname.replace(/\/$/, '') === '/vendor/settings'
  const rawSection = onVendorSettings ? (getSearchParam('section') ?? params?.section) : null
  const settingsSection = Array.isArray(rawSection) ? rawSection[0] : rawSection
  const fallbackHref =
    settingsSection && settingsSection !== 'hub'
      ? vendorRoutes.settings
      : resolveBackFallback(pathname, isDesktop)
  const navigatingRef = useRef(false)

  const goBack = useCallback(() => {
    if (navigatingRef.current) return

    const fromPath = pathname

    // Manage Shop hub replaces marketplace tabs. History often stays inside
    // `/vendor/*`, so Back must leave the console and restore Commerce / other tabs.
    if (isVendorConsoleHub(fromPath)) {
      navigatingRef.current = true
      navigateApp(commerceRoutes.home)
      if (Platform.OS === 'web') {
        window.setTimeout(() => {
          navigatingRef.current = false
        }, 120)
      } else {
        requestAnimationFrame(() => {
          navigatingRef.current = false
        })
      }
      return
    }

    let canGoBack = false
    try {
      canGoBack = typeof router.canGoBack === 'function' && router.canGoBack()
    } catch {
      canGoBack = false
    }

    if (canGoBack) {
      navigatingRef.current = true
      // Native: call back() immediately — startTransition deferred back() felt hung.
      const runBack = () => {
        router.back()
      }
      if (Platform.OS === 'web') {
        startTransition(runBack)
      } else {
        runBack()
      }

      // Web SPAs / Slot stacks sometimes report canGoBack but back() no-ops.
      // If the path hasn't changed shortly after, fall back to the parent route.
      if (Platform.OS === 'web') {
        const fromSearch = window.location.search
        window.setTimeout(() => {
          navigatingRef.current = false
          const current = window.location.pathname.replace(/\/$/, '') || '/'
          const expected = fromPath.replace(/\/$/, '') || '/'
          // Query-only steps (e.g. `?section=`) are real history moves too.
          if (current === expected && window.location.search === fromSearch) {
            navigateApp(fallbackHref)
          }
        }, 120)
        return
      }

      // Native: clear the lock on the next frame so rapid taps aren't dropped,
      // but don't block the JS thread waiting for the previous heavy screen.
      requestAnimationFrame(() => {
        navigatingRef.current = false
      })
      return
    }

    navigatingRef.current = false
    navigateApp(fallbackHref)
  }, [fallbackHref, pathname, router])

  return {
    showBack,
    goBack,
    fallbackHref: fallbackHref as Href,
  }
}

/** @deprecated Prefer `useAppBackNavigation`. */
export const useMobileBackNavigation = useAppBackNavigation

function resolveBackFallback(pathname: string, isDesktop: boolean): Href {
  // Desktop settings hub redirects index → /settings/account, so section→hub would loop.
  // Leave Settings entirely from any settings surface on desktop.
  if (isDesktop && (pathname === '/settings' || pathname.startsWith('/settings/'))) {
    return communityRoutes.home
  }
  if (!isDesktop && pathname.startsWith('/settings/')) {
    return routes.settings
  }
  return getMobileBackFallback(pathname)
}
