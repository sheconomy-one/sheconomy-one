import { classesRouteLoader, peekClassesRouteCache } from '~/class/lib/classes-route-loader'

export async function loader() {
  return classesRouteLoader('video', '/class')
}

export { peekClassesRouteCache }

/** KeepAlive owns the Class catalog so product-tab switches stay instant. */
export default function ClassHomePage() {
  return null
}
