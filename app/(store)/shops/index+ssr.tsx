import { useLoader } from 'one'

import { shopsBrowseLoader } from '~/commerce/lib/shops-browse-loader'
import { ShopsBrowseScreen } from '~/commerce/screens/ShopsBrowseScreen'

export async function loader() {
  return shopsBrowseLoader()
}

export default function ShopsBrowsePage() {
  const data = useLoader(loader)
  return <ShopsBrowseScreen initialPage={data} />
}
