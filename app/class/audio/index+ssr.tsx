import { classesRouteLoader } from '~/class/lib/classes-route-loader'

export async function loader() {
  return classesRouteLoader('audio', '/class/audio')
}

/** KeepAlive owns Class Audio so catalog tab switches stay instant. */
export default function ClassAudioPage() {
  return null
}
