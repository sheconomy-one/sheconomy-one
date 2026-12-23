import { SpaRedirect } from '~/components/navigation/SpaRedirect'
import { commerceRoutes } from '~/lib/routes'

export default function CreateMyShopRoute() {
  return <SpaRedirect href={commerceRoutes.createShop} />
}
