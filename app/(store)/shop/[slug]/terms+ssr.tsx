import { useLoader } from 'one'

import { ShopLegalScreen } from '~/commerce/screens/ShopLegalScreen'
import { shopLegalLoader } from '~/commerce/lib/shop-legal-loader'

export async function loader(props: Parameters<typeof shopLegalLoader>[0]) {
  return shopLegalLoader(props, 'terms')
}

export default function ShopTermsRoute() {
  const initial = useLoader(loader)
  return <ShopLegalScreen docType="terms" initial={initial} />
}
