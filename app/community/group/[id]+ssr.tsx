import { AppErrorBoundary } from '~/components/AppErrorBoundary'
import { SpaLoaderScreen } from '~/components/navigation/SpaLoaderScreen'
import { usePageSeo } from '~/components/seo/RouteSeo'
import { GroupScreen } from '~/community/screens/GroupScreen'
import { groupSeoLoader } from '~/lib/seo/entity-seo-loaders'

export async function loader(props: Parameters<typeof groupSeoLoader>[0]) {
  return groupSeoLoader(props)
}

function GroupPageBody({ data }: { data: Awaited<ReturnType<typeof loader>> | null }) {
  usePageSeo(data?.seo ?? null)
  return (
    <AppErrorBoundary scope="Group">
      <GroupScreen />
    </AppErrorBoundary>
  )
}

export default function GroupPage() {
  return (
    <SpaLoaderScreen loader={loader}>{(data) => <GroupPageBody data={data} />}</SpaLoaderScreen>
  )
}
