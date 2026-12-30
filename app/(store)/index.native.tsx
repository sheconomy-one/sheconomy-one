import { homeLoader } from '~/commerce/screens/HomeScreen'

export { homeLoader as loader }

/** KeepAlive owns marketplace home so tab revisits do not remount it. */
export default function StoreHomeScreen() {
  return null
}
