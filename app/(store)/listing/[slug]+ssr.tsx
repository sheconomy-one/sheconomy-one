import { ListingScreen } from '~/commerce/screens/ListingScreen'
import { listingLoader, peekListingLoaderCache } from '~/commerce/lib/listing-loader'
import { SpaLoaderScreen } from '~/components/navigation/SpaLoaderScreen'

export async function loader(props: Parameters<typeof listingLoader>[0]) {
  return listingLoader(props)
}

export default function ListingDetailPage() {
  return (
    <SpaLoaderScreen loader={loader} readCache={peekListingLoaderCache}>
      {(initial) => <ListingScreen initial={initial} />}
    </SpaLoaderScreen>
  )
}
