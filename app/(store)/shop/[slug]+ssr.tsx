import { ShopScreen } from '~/commerce/screens/ShopScreen'
import { peekShopLoaderCache, shopLoader } from '~/commerce/lib/shop-loader'
import { SpaLoaderScreen } from '~/components/navigation/SpaLoaderScreen'

export async function loader(props: Parameters<typeof shopLoader>[0]) {
  return shopLoader(props)
}

export default function ShopPage() {
  return (
    <SpaLoaderScreen loader={loader} readCache={peekShopLoaderCache}>
      {(initial) => <ShopScreen initial={initial} />}
    </SpaLoaderScreen>
  )
}
