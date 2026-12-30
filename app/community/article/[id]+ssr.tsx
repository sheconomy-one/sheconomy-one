import { AppErrorBoundary } from '~/components/AppErrorBoundary'
import { SpaLoaderScreen } from '~/components/navigation/SpaLoaderScreen'
import { usePageSeo } from '~/components/seo/RouteSeo'
import { ArticleDetailScreen } from '~/community/screens/ArticleDetailScreen'
import { articleSeoLoader } from '~/lib/seo/entity-seo-loaders'

export async function loader(props: Parameters<typeof articleSeoLoader>[0]) {
  return articleSeoLoader(props)
}

function ArticlePageBody({ data }: { data: Awaited<ReturnType<typeof loader>> | null }) {
  usePageSeo(data?.seo ?? null)
  return (
    <AppErrorBoundary scope="Article">
      <ArticleDetailScreen />
    </AppErrorBoundary>
  )
}

export default function ArticlePage() {
  return (
    <SpaLoaderScreen loader={loader}>{(data) => <ArticlePageBody data={data} />}</SpaLoaderScreen>
  )
}
