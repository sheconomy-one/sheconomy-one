import type { ReactNode } from 'react'
import { useLoader } from 'one'

import { canPaintFeedCache } from '~/lib/cache/web-hydrate'

type SpaLoaderScreenProps<T> = {
  loader: () => Promise<T>
  readCache: () => T | null
  children: (data: T | null) => ReactNode
}

/**
 * First web document still hydrates from the SSR loader.
 * After hydrate, SPA tab switches mount immediately from cache instead of
 * throwing One's loader promise (which left the previous tab on screen).
 */
export function SpaLoaderScreen<T>({ loader, readCache, children }: SpaLoaderScreenProps<T>) {
  if (canPaintFeedCache()) {
    return <>{children(readCache())}</>
  }
  return <SsrLoaderScreen loader={loader}>{children}</SsrLoaderScreen>
}

function SsrLoaderScreen<T>({
  loader,
  children,
}: {
  loader: () => Promise<T>
  children: (data: T | null) => ReactNode
}) {
  const data = useLoader(loader)
  return <>{children(data ?? null)}</>
}
