import { useEffect, useState } from 'react'

import { toUserFacingError } from '~/lib/errors/user-facing'
import { peekAppCache } from '~/lib/cache/app-cache'
import { CACHE_KEYS } from '~/lib/bootstrap/cache-keys'
import { homeLoader, HomeScreen } from '~/commerce/screens/HomeScreen'

type HomeLoaderResult = Awaited<ReturnType<typeof homeLoader>>

/**
 * Store home is SPA — no SSR wait on marketplace APIs.
 * Peek warm cache for instant shell; refresh in background.
 * Listing/shop/category keep +ssr for OG.
 */
export default function StoreHomePage() {
  const [result, setResult] = useState<HomeLoaderResult | null>(
    () => peekAppCache<HomeLoaderResult>(CACHE_KEYS.home) ?? null,
  )
  const [loading, setLoading] = useState(() => !peekAppCache(CACHE_KEYS.home)?.data)

  useEffect(() => {
    let active = true
    void homeLoader().then(
      (nextResult) => {
        if (!active) return
        setResult(nextResult)
        setLoading(false)
      },
      (error: unknown) => {
        if (!active) return
        setResult({
          data: null,
          error: toUserFacingError(
            error,
            'We couldn’t load shops right now. Please try again shortly.',
          ),
        })
        setLoading(false)
      },
    )
    return () => {
      active = false
    }
  }, [])

  return (
    <HomeScreen
      data={result?.data ?? null}
      error={result?.error ?? null}
      loading={loading}
    />
  )
}
