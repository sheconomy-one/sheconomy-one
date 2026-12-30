import { AppErrorBoundary } from '~/components/AppErrorBoundary'
import { SpaLoaderScreen } from '~/components/navigation/SpaLoaderScreen'
import { usePageSeo } from '~/components/seo/RouteSeo'
import { ProfileShopScreen } from '~/community/screens/ProfileShopScreen'
import { profileShopSeoLoader } from '~/lib/seo/entity-seo-loaders'

export async function loader(props: Parameters<typeof profileShopSeoLoader>[0]) {
  return profileShopSeoLoader(props)
}

function ProfileShopBody({ data }: { data: Awaited<ReturnType<typeof loader>> | null }) {
  usePageSeo(data?.seo ?? null)
  return (
    <AppErrorBoundary scope="ProfileShop">
      <ProfileShopScreen />
    </AppErrorBoundary>
  )
}

export default function ProfileShopPage() {
  return (
    <SpaLoaderScreen loader={loader}>{(data) => <ProfileShopBody data={data} />}</SpaLoaderScreen>
  )
}
