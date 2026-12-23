import { useLoader } from 'one'

import { BrowseScreen } from '~/commerce/screens/BrowseScreen'
import { browseLoader } from '~/commerce/lib/browse-loader'

export async function loader(props: Parameters<typeof browseLoader>[0]) {
  return browseLoader(props)
}

export default function BrowseKindPage() {
  const initial = useLoader(loader)
  return <BrowseScreen initialPage={initial} />
}
