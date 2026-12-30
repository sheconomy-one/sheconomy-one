import { AppErrorBoundary } from '~/components/AppErrorBoundary'
import { SpaLoaderScreen } from '~/components/navigation/SpaLoaderScreen'
import { usePageSeo } from '~/components/seo/RouteSeo'
import { HashtagFeedScreen } from '~/community/screens/HashtagFeedScreen'
import { hashtagSeoLoader } from '~/lib/seo/entity-seo-loaders'

export async function loader(props: Parameters<typeof hashtagSeoLoader>[0]) {
  return hashtagSeoLoader(props)
}

function HashtagPageBody({ data }: { data: Awaited<ReturnType<typeof loader>> | null }) {
  usePageSeo(data?.seo ?? null)
  return (
    <AppErrorBoundary scope="Hashtag">
      <HashtagFeedScreen />
    </AppErrorBoundary>
  )
}

export default function HashtagPage() {
  return (
    <SpaLoaderScreen loader={loader}>{(data) => <HashtagPageBody data={data} />}</SpaLoaderScreen>
  )
}
