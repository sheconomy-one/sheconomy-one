import { ShopLegalScreen } from '~/commerce/screens/ShopLegalScreen'
import { shopLegalLoader } from '~/commerce/lib/shop-legal-loader'
import { SpaLoaderScreen } from '~/components/navigation/SpaLoaderScreen'

export async function loader(props: Parameters<typeof shopLegalLoader>[0]) {
  return shopLegalLoader(props, 'terms')
}

export default function ShopTermsRoute() {
  return (
    <SpaLoaderScreen loader={loader}>
      {(initial) => <ShopLegalScreen docType="terms" initial={initial} />}
    </SpaLoaderScreen>
  )
}
