import { classesRouteLoader, peekClassesRouteCache } from '~/class/lib/classes-route-loader'
import { ClassesScreen } from '~/class/screens/ClassesScreen'
import { SpaLoaderScreen } from '~/components/navigation/SpaLoaderScreen'

export async function loader() {
  return classesRouteLoader('video', '/class')
}

export default function ClassHomePage() {
  return (
    <SpaLoaderScreen loader={loader} readCache={() => peekClassesRouteCache('video')}>
      {(bootstrap) => <ClassesScreen bootstrap={bootstrap} />}
    </SpaLoaderScreen>
  )
}
