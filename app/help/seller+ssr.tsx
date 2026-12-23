import { useLoader } from 'one'

import { helpLoader } from '~/lib/help/help-loader'
import { HelpSupportScreen } from '~/screens/HelpSupportScreen'

export async function loader() {
  return helpLoader('seller')
}

/** Seller Support — separate from Customer Service. */
export default function SellerHelpRoute() {
  const bootstrap = useLoader(loader)
  return <HelpSupportScreen audience="seller" bootstrap={bootstrap} />
}
