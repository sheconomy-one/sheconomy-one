import { classesRouteLoader } from '~/class/lib/classes-route-loader'

export async function loader() {
  return classesRouteLoader('video', '/class/video')
}

/** KeepAlive owns Class Video so catalog tab switches stay instant. */
export default function ClassVideoPage() {
  return null
}
