import { useEffect, useState } from 'react'
import { useLoader } from 'one'

import { toUserFacingError } from '~/lib/errors/user-facing'
import { peekAppCache } from '~/lib/cache/app-cache'
import { CACHE_KEYS } from '~/lib/bootstrap/cache-keys'
import { homeLoader, HomeScreen } from '~/commerce/screens/HomeScreen'

type HomeLoaderResult = Awaited<ReturnType<typeof homeLoader>>

/** Serve warm server cache when available; cold requests must not wait on marketplace APIs. */
export function loader(): HomeLoaderResult | null {
  const cached = peekAppCache<HomeLoaderResult>(CACHE_KEYS.home)
  return cached?.data ? cached : null
}

export default function StoreHomePage() {
  const cachedResult = useLoader(loader)
  const [result, setResult] = useState(cachedResult)
  const [loading, setLoading] = useState(!cachedResult?.data)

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
