import { useLoader } from 'one'

import { classesRouteLoader } from '~/class/lib/classes-route-loader'
import { ClassesScreen } from '~/class/screens/ClassesScreen'

export async function loader() {
  return classesRouteLoader('video', '/class/video')
}

export default function ClassVideoPage() {
  const bootstrap = useLoader(loader)
  return <ClassesScreen bootstrap={bootstrap} />
}
