import { Platform } from 'react-native'

let webAppHydrated = Platform.OS !== 'web'

/** Call after the first web client paint so later tab mounts can reuse cache. */
export function markWebAppHydrated(): void {
  webAppHydrated = true
}

/**
 * Native can paint disk/memory cache on first render.
 * Web SSR and the first hydrated document must not, or React #418 fires.
 * After hydrate, SPA tab switches can paint cache immediately.
 */
export function canPaintFeedCache(): boolean {
  if (Platform.OS !== 'web') return true
  return typeof window !== 'undefined' && webAppHydrated
}
