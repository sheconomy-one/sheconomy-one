import { AppErrorBoundary } from '~/components/AppErrorBoundary'
import { SpaLoaderScreen } from '~/components/navigation/SpaLoaderScreen'
import { usePageSeo } from '~/components/seo/RouteSeo'
import { EventDetailScreen } from '~/community/screens/EventDetailScreen'
import { eventSeoLoader } from '~/lib/seo/entity-seo-loaders'

export async function loader(props: Parameters<typeof eventSeoLoader>[0]) {
  return eventSeoLoader(props)
}

function EventPageBody({ data }: { data: Awaited<ReturnType<typeof loader>> | null }) {
  usePageSeo(data?.seo ?? null)
  return (
    <AppErrorBoundary scope="Event">
      <EventDetailScreen />
    </AppErrorBoundary>
  )
}

export default function EventPage() {
  return (
    <SpaLoaderScreen loader={loader}>{(data) => <EventPageBody data={data} />}</SpaLoaderScreen>
  )
}
