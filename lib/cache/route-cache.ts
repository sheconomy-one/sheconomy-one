import { Platform } from 'react-native'

import { hydrateAppCacheSync, peekAppCache } from '~/lib/cache/app-cache'
import { canPaintFeedCache } from '~/lib/cache/web-hydrate'

/** Read a route payload from memory/localStorage after the first web hydrate. */
export function peekRouteCache<T>(key: string): T | null {
  if (!canPaintFeedCache()) return null
  if (Platform.OS === 'web') hydrateAppCacheSync([key])
  return peekAppCache<T>(key)
}
