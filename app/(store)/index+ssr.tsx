import { homeLoader } from '~/commerce/screens/HomeScreen'

export async function loader() {
  return homeLoader()
}

/** KeepAlive owns marketplace home so Community ↔ Commerce switches stay instant. */
export default function StoreHomePage() {
  return null
}
