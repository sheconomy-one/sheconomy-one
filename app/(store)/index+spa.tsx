import { useEffect, useState } from 'react'

import { toUserFacingError } from '~/lib/errors/user-facing'
import { homeLoader, HomeScreen } from '~/commerce/screens/HomeScreen'

type HomeLoaderResult = Awaited<ReturnType<typeof homeLoader>>

/**
 * Store home is SPA — no SSR wait on marketplace APIs.
 * Hero + categories paint from client bootstrap; listing/shop/category keep +ssr for OG.
 */
export default function StoreHomePage() {
  const [result, setResult] = useState<HomeLoaderResult | null>(null)
  const [loading, setLoading] = useState(true)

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
