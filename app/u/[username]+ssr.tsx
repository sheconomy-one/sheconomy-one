import { useLocalSearchParams } from 'one'

import { AppErrorBoundary } from '~/components/AppErrorBoundary'
import { SpaLoaderScreen } from '~/components/navigation/SpaLoaderScreen'
import { usePageSeo } from '~/components/seo/RouteSeo'
import { CreatorHubScreen } from '~/commerce/screens/CreatorHubScreen'
import { creatorHubSeoLoader } from '~/lib/seo/entity-seo-loaders'

export async function loader(props: Parameters<typeof creatorHubSeoLoader>[0]) {
  return creatorHubSeoLoader(props)
}

function CreatorHubBody({ data }: { data: Awaited<ReturnType<typeof loader>> | null }) {
  usePageSeo(data?.seo ?? null)
  const params = useLocalSearchParams<{ username?: string | string[] }>()
  const raw = params.username
  const username = Array.isArray(raw) ? raw[0] ?? '' : raw ?? ''
  return (
    <AppErrorBoundary scope="CreatorHub">
      <CreatorHubScreen username={username} />
    </AppErrorBoundary>
  )
}

export default function CreatorHubPage() {
  return (
    <SpaLoaderScreen loader={loader}>{(data) => <CreatorHubBody data={data} />}</SpaLoaderScreen>
  )
}
