import { helpLoader } from '~/lib/help/help-loader'
import { SpaLoaderScreen } from '~/components/navigation/SpaLoaderScreen'
import { HelpSupportScreen } from '~/screens/HelpSupportScreen'

export async function loader() {
  return helpLoader('customer')
}

/** Shared Help & Support hub for every product tab. */
export default function HelpRoute() {
  return (
    <SpaLoaderScreen loader={loader}>
      {(bootstrap) => <HelpSupportScreen bootstrap={bootstrap} />}
    </SpaLoaderScreen>
  )
}
