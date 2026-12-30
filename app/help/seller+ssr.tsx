import { helpLoader } from '~/lib/help/help-loader'
import { SpaLoaderScreen } from '~/components/navigation/SpaLoaderScreen'
import { HelpSupportScreen } from '~/screens/HelpSupportScreen'

export async function loader() {
  return helpLoader('seller')
}

/** Seller Support — separate from Customer Service. */
export default function SellerHelpRoute() {
  return (
    <SpaLoaderScreen loader={loader}>
      {(bootstrap) => <HelpSupportScreen audience="seller" bootstrap={bootstrap} />}
    </SpaLoaderScreen>
  )
}
