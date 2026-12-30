import { AppErrorBoundary } from '~/components/AppErrorBoundary'
import { SpaLoaderScreen } from '~/components/navigation/SpaLoaderScreen'
import { usePageSeo } from '~/components/seo/RouteSeo'
import { JobDetailScreen } from '~/community/screens/JobDetailScreen'
import { jobSeoLoader } from '~/lib/seo/entity-seo-loaders'

export async function loader(props: Parameters<typeof jobSeoLoader>[0]) {
  return jobSeoLoader(props)
}

function JobPageBody({ data }: { data: Awaited<ReturnType<typeof loader>> | null }) {
  usePageSeo(data?.seo ?? null)
  return (
    <AppErrorBoundary scope="Job">
      <JobDetailScreen />
    </AppErrorBoundary>
  )
}

export default function JobPage() {
  return (
    <SpaLoaderScreen loader={loader}>{(data) => <JobPageBody data={data} />}</SpaLoaderScreen>
  )
}
