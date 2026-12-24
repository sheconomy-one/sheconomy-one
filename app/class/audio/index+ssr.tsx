import { classesRouteLoader, peekClassesRouteCache } from '~/class/lib/classes-route-loader'
import { ClassesScreen } from '~/class/screens/ClassesScreen'
import { SpaLoaderScreen } from '~/components/navigation/SpaLoaderScreen'

export async function loader() {
  return classesRouteLoader('audio', '/class/audio')
}

export default function ClassAudioPage() {
  return (
    <SpaLoaderScreen loader={loader} readCache={() => peekClassesRouteCache('audio')}>
      {(bootstrap) => <ClassesScreen bootstrap={bootstrap} />}
    </SpaLoaderScreen>
  )
}
