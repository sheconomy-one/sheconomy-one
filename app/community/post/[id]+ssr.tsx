import { AppErrorBoundary } from '~/components/AppErrorBoundary'
import { SpaLoaderScreen } from '~/components/navigation/SpaLoaderScreen'
import { usePageSeo } from '~/components/seo/RouteSeo'
import { PostDetailScreen } from '~/community/screens/PostDetailScreen'
import { postSeoLoader } from '~/community/lib/post-seo-loader'

export async function loader(props: Parameters<typeof postSeoLoader>[0]) {
  return postSeoLoader(props)
}

function CommunityPostDetailBody({
  data,
}: {
  data: Awaited<ReturnType<typeof loader>> | null
}) {
  usePageSeo(data?.seo ?? null)
  return (
    <AppErrorBoundary scope="PostDetail">
      <PostDetailScreen />
    </AppErrorBoundary>
  )
}

/**
 * SSR post detail — crawlers (WhatsApp / Facebook / LinkedIn) need `og:image`
 * in the first HTML response. After hydrate, SPA navigation paints immediately
 * instead of waiting on One's loader.
 */
export default function CommunityPostDetailPage() {
  return (
    <SpaLoaderScreen loader={loader}>
      {(data) => <CommunityPostDetailBody data={data} />}
    </SpaLoaderScreen>
  )
}
