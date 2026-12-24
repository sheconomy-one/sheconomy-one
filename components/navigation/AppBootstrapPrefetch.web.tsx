import { warmCriticalAppCaches } from '~/lib/bootstrap/warm-app-cache'

warmCriticalAppCaches()

/** Prefetch now runs from WebCacheBoot so it is not blocked by InteractionMount. */
export function AppBootstrapPrefetch() {
  return null
}
