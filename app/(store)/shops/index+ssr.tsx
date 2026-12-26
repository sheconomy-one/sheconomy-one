import { shopsBrowseLoader, peekShopsBrowseCache } from '~/commerce/lib/shops-browse-loader'
import { ShopsBrowseScreen } from '~/commerce/screens/ShopsBrowseScreen'
import { SpaLoaderScreen } from '~/components/navigation/SpaLoaderScreen'

export async function loader() {
  return shopsBrowseLoader()
}

export default function ShopsBrowsePage() {
  return (
    <SpaLoaderScreen loader={loader} readCache={peekShopsBrowseCache}>
      {(data) => <ShopsBrowseScreen initialPage={data} />}
    </SpaLoaderScreen>
  )
}
