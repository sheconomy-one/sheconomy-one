import { AppErrorBoundary } from '~/components/AppErrorBoundary'
import { SpaLoaderScreen } from '~/components/navigation/SpaLoaderScreen'
import { usePageSeo } from '~/components/seo/RouteSeo'
import { PublicProfileScreen } from '~/community/screens/PublicProfileScreen'
import { profileSeoLoader } from '~/lib/seo/entity-seo-loaders'

export async function loader(props: Parameters<typeof profileSeoLoader>[0]) {
  return profileSeoLoader(props)
}

function PublicProfileBody({ data }: { data: Awaited<ReturnType<typeof loader>> | null }) {
  usePageSeo(data?.seo ?? null)
  return (
    <AppErrorBoundary scope="PublicProfile">
      <PublicProfileScreen />
    </AppErrorBoundary>
  )
}

export default function PublicProfilePage() {
  return (
    <SpaLoaderScreen loader={loader}>
      {(data) => <PublicProfileBody data={data} />}
    </SpaLoaderScreen>
  )
}
