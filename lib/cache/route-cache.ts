import { Platform } from 'react-native'

import { hydrateAppCacheSync, peekAppCache } from '~/lib/cache/app-cache'
import { canPaintFeedCache } from '~/lib/cache/web-hydrate'

/** Path segment after `prefix` (`/listing/foo` → `foo`). */
export function currentPathSegmentAfter(prefix: string): string | null {
  if (typeof window === 'undefined') return null
  const parts = window.location.pathname.split('/').filter(Boolean)
  const idx = parts.indexOf(prefix)
  if (idx < 0 || !parts[idx + 1]) return null
  try {
    return decodeURIComponent(parts[idx + 1]!)
  } catch {
    return parts[idx + 1]!
  }
}

/** Read a route payload from memory/localStorage after the first web hydrate. */
export function peekRouteCache<T>(key: string): T | null {
  if (!canPaintFeedCache()) return null
  if (Platform.OS === 'web') hydrateAppCacheSync([key])
  return peekAppCache<T>(key)
}
