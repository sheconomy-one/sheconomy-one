import { useLoader } from 'one'

import { ShopLegalScreen } from '~/commerce/screens/ShopLegalScreen'
import { shopLegalLoader } from '~/commerce/lib/shop-legal-loader'

export async function loader(props: Parameters<typeof shopLegalLoader>[0]) {
  return shopLegalLoader(props, 'privacy')
}

export default function ShopPrivacyRoute() {
  const initial = useLoader(loader)
  return <ShopLegalScreen docType="privacy" initial={initial} />
}
