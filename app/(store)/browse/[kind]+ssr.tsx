import { BrowseScreen } from '~/commerce/screens/BrowseScreen'
import { browseLoader, peekBrowseLoaderCache } from '~/commerce/lib/browse-loader'
import { SpaLoaderScreen } from '~/components/navigation/SpaLoaderScreen'

export async function loader(props: Parameters<typeof browseLoader>[0]) {
  return browseLoader(props)
}

export default function BrowseKindPage() {
  return (
    <SpaLoaderScreen loader={loader} readCache={peekBrowseLoaderCache}>
      {(initial) => <BrowseScreen initialPage={initial} />}
    </SpaLoaderScreen>
  )
}
