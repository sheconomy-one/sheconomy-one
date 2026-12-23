import { useLoader } from 'one'

import { helpLoader } from '~/lib/help/help-loader'
import { HelpSupportScreen } from '~/screens/HelpSupportScreen'

export async function loader() {
  return helpLoader('customer')
}

/** Shared Help & Support hub for every product tab. */
export default function HelpRoute() {
  const bootstrap = useLoader(loader)
  return <HelpSupportScreen bootstrap={bootstrap} />
}
