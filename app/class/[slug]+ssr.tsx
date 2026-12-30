import { AppErrorBoundary } from '~/components/AppErrorBoundary'
import { SpaLoaderScreen } from '~/components/navigation/SpaLoaderScreen'
import { usePageSeo } from '~/components/seo/RouteSeo'
import { ProgramScreen } from '~/class/screens/ProgramScreen'
import { programSeoLoader } from '~/lib/seo/entity-seo-loaders'

export async function loader(props: Parameters<typeof programSeoLoader>[0]) {
  return programSeoLoader(props)
}

function ProgramPageBody({ data }: { data: Awaited<ReturnType<typeof loader>> | null }) {
  usePageSeo(data?.seo ?? null)
  return (
    <AppErrorBoundary scope="Program">
      <ProgramScreen initialProgram={data?.program ?? null} />
    </AppErrorBoundary>
  )
}

export default function ProgramPage() {
  return (
    <SpaLoaderScreen loader={loader}>{(data) => <ProgramPageBody data={data} />}</SpaLoaderScreen>
  )
}
