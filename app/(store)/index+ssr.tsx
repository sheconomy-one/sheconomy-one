import { useEffect, useState } from 'react'

import { peekHomeLoaderCache, type HomeLoaderPayload } from '~/commerce/lib/home-loader'
import { homeLoader, HomeScreen, type HomeBootstrapData } from '~/commerce/screens/HomeScreen'
import { SpaLoaderScreen } from '~/components/navigation/SpaLoaderScreen'

export async function loader() {
  return homeLoader()
}

function StoreHomeBody({ result }: { result: HomeLoaderPayload | null }) {
  const ssrData = result?.data ?? null
  const [clientData, setClientData] = useState<HomeBootstrapData | null>(null)
  const [recovering, setRecovering] = useState(!ssrData)

  // The SSR loader gives up after its time budget on cold functions and ships
  // `data: null`; without this the hero and stats stay empty for the session.
  useEffect(() => {
    if (ssrData) return
    let cancelled = false
    setRecovering(true)
    void Promise.all([
      import('~/commerce/lib/commerce'),
      import('~/lib/bootstrap/home-feed-cache'),
    ])
      .then(async ([{ fetchHomeBootstrap }, { seedHomeFeedCaches }]) => {
        const { data, feedSeeds } = await fetchHomeBootstrap()
        if (cancelled || !data) return
        if (feedSeeds) seedHomeFeedCaches(feedSeeds)
        setClientData(data)
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setRecovering(false)
      })
    return () => {
      cancelled = true
    }
  }, [ssrData])

  const data = ssrData ?? clientData
  return (
    <HomeScreen
      data={data}
      error={data ? null : (result?.error ?? null)}
      loading={!data && recovering}
    />
  )
}

/**
 * Store home SSR so preview HTML paints the marketplace shell instead of an
 * empty SPA body. Native keeps `index.native.tsx`.
 */
export default function StoreHomePage() {
  return (
    <SpaLoaderScreen loader={loader} readCache={peekHomeLoaderCache}>
      {(result) => <StoreHomeBody result={result} />}
    </SpaLoaderScreen>
  )
}
