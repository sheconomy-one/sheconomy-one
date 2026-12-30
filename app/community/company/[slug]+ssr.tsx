import { AppErrorBoundary } from '~/components/AppErrorBoundary'
import { SpaLoaderScreen } from '~/components/navigation/SpaLoaderScreen'
import { usePageSeo } from '~/components/seo/RouteSeo'
import { CompanyPageScreen } from '~/community/screens/CompanyPageScreen'
import { companySeoLoader } from '~/lib/seo/entity-seo-loaders'

export async function loader(props: Parameters<typeof companySeoLoader>[0]) {
  return companySeoLoader(props)
}

function CompanyPageBody({ data }: { data: Awaited<ReturnType<typeof loader>> | null }) {
  usePageSeo(data?.seo ?? null)
  return (
    <AppErrorBoundary scope="Company">
      <CompanyPageScreen />
    </AppErrorBoundary>
  )
}

export default function CompanyPage() {
  return (
    <SpaLoaderScreen loader={loader}>{(data) => <CompanyPageBody data={data} />}</SpaLoaderScreen>
  )
}
