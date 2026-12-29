import { useEffect, useRef } from 'react'
import { Linking, Platform } from 'react-native'
import { usePathname } from 'one'

import { openAppPath, pathFromIncomingUrl } from '~/lib/platform/linking'
import {
  clearPendingUniversalLink,
  peekPendingUniversalLink,
  rememberUniversalLink,
  takePendingUniversalLink,
} from '~/lib/platform/pending-universal-link'

/** Grace period for One's own linking listener to route the URL first. */
const HANDOFF_GRACE_MS = 350

function normalizePath(value: string): string {
  const [path = '/'] = value.split('?')
  return path.replace(/\/+$/, '') || '/'
}

/**
 * Safety net for https://www.sheconomy.in / https://sheconomy.in / sheconomy://
 * links that the OS hands to the app (Universal Links, App Links, custom
 * scheme).
 *
 * One Router already receives the same prefixes and routes both the launch URL
 * and warm `url` events, so this host waits a moment and only navigates when
 * the router did not land on the incoming path — otherwise every deep link
 * would push the destination screen twice.
 *
 * The path is also kept for a couple of minutes so a cold start that lands on
 * home (for example after an OTA reload) still opens the shared link.
 */
export function UniversalLinksHost() {
  const pathname = usePathname()
  const pathnameRef = useRef(pathname)
  pathnameRef.current = pathname

  useEffect(() => {
    if (Platform.OS === 'web') return

    let disposed = false
    const timers = new Set<ReturnType<typeof setTimeout>>()
    let lastHandled: string | null = null

    const routeIfNeeded = (path: string, attempt = 0) => {
      const timer = setTimeout(() => {
        timers.delete(timer)
        if (disposed) return
        if (normalizePath(path) === normalizePath(pathnameRef.current ?? '/')) {
          void clearPendingUniversalLink()
          return
        }
        void openAppPath(path)
        // iOS can ignore the first push while guest sign-in is covering a
        // gated route. Retry until the router lands on the incoming path.
        if (attempt < 4) routeIfNeeded(path, attempt + 1)
      }, attempt === 0 ? HANDOFF_GRACE_MS : 400)
      timers.add(timer)
    }

    const handleUrl = (url: string | null) => {
      if (!url || disposed || lastHandled === url) return
      lastHandled = url

      const path = pathFromIncomingUrl(url)
      if (!path) return
      void rememberUniversalLink(path)
      routeIfNeeded(path)
    }

    void Linking.getInitialURL().then(async (url) => {
      if (url) {
        handleUrl(url)
        return
      }
      const pending = await takePendingUniversalLink()
      if (!pending || disposed) return
      lastHandled = pending
      routeIfNeeded(pending)
    })
    const sub = Linking.addEventListener('url', ({ url }) => handleUrl(url))

    return () => {
      disposed = true
      for (const timer of timers) clearTimeout(timer)
      timers.clear()
      sub.remove()
    }
  }, [])

  useEffect(() => {
    if (Platform.OS === 'web') return
    const current = normalizePath(pathname ?? '/')
    if (current === '/') return
    void peekPendingUniversalLink().then((pending) => {
      if (!pending) return
      if (normalizePath(pending) === current) {
        void clearPendingUniversalLink()
        return
      }
      // The member already moved on; do not bounce them back later.
      if (current !== '/') void clearPendingUniversalLink()
    })
  }, [pathname])

  return null
}
