import { useLoader } from 'one'

import { classesRouteLoader } from '~/class/lib/classes-route-loader'
import { ClassesScreen } from '~/class/screens/ClassesScreen'

export async function loader() {
  return classesRouteLoader('audio', '/class/audio')
}

export default function ClassAudioPage() {
  const bootstrap = useLoader(loader)
  return <ClassesScreen bootstrap={bootstrap} />
}
