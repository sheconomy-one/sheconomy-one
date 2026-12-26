import { classesRouteLoader, peekClassesRouteCache } from '~/class/lib/classes-route-loader'
import { ClassesScreen } from '~/class/screens/ClassesScreen'
import { SpaLoaderScreen } from '~/components/navigation/SpaLoaderScreen'

export async function loader() {
  return classesRouteLoader('video', '/class/video')
}

export default function ClassVideoPage() {
  return (
    <SpaLoaderScreen loader={loader} readCache={() => peekClassesRouteCache('video')}>
      {(bootstrap) => <ClassesScreen bootstrap={bootstrap} />}
    </SpaLoaderScreen>
  )
}
