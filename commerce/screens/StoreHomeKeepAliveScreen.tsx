import { useEffect, useState } from 'react'

import { peekHomeLoaderCache, type HomeLoaderPayload } from '~/commerce/lib/home-loader'
import { homeLoader, HomeScreen, type HomeBootstrapData } from '~/commerce/screens/HomeScreen'
import { AppErrorBoundary } from '~/components/AppErrorBoundary'

/**
 * Commerce home stays mounted after the first visit so Community ↔ Commerce
 * tab switches restore the marketplace immediately.
 */
export function StoreHomeKeepAliveScreen() {
  const cached = peekHomeLoaderCache()
  const [data, setData] = useState<HomeBootstrapData | null>(cached?.data ?? null)
  const [error, setError] = useState<string | null>(cached?.error ?? null)
  const [loading, setLoading] = useState(!cached?.data)

  useEffect(() => {
    let cancelled = false
    if (!cached?.data) setLoading(true)
    void homeLoader()
      .then((result: HomeLoaderPayload) => {
        if (cancelled) return
        if (result.data) setData(result.data)
        setError(result.error)
      })
      .catch(() => {
        if (!cancelled) {
          setError('We couldn’t load shops right now. Please try again shortly.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
    // First mount only — keep-alive revisits reuse this tree.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <AppErrorBoundary scope="Home">
      <HomeScreen data={data} error={data ? null : error} loading={!data && loading} />
    </AppErrorBoundary>
  )
}
