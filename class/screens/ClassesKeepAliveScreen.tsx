import { usePathname } from 'one'
import { useEffect, useState } from 'react'

import {
  classesRouteLoader,
  peekClassesRouteCache,
} from '~/class/lib/classes-route-loader'
import type { ClassesBootstrapData } from '~/class/lib/classes-loader'
import { mediaTabFromPath } from '~/class/lib/media-tab'
import { ClassesScreen } from '~/class/screens/ClassesScreen'
import { AppErrorBoundary } from '~/components/AppErrorBoundary'
import { useKeepAlivePathname } from '~/lib/navigation/keep-alive-route'

/**
 * Class catalog stays mounted after the first visit so Commerce ↔ Class
 * switches restore programs immediately instead of remounting a skeleton.
 */
export function ClassesKeepAliveScreen() {
  const pathname = useKeepAlivePathname(usePathname())
  const mediaTab = mediaTabFromPath(pathname)
  const cached = peekClassesRouteCache(mediaTab)
  const [bootstrap, setBootstrap] = useState<ClassesBootstrapData | null>(cached)

  useEffect(() => {
    let cancelled = false
    setBootstrap(peekClassesRouteCache(mediaTab))
    const path = mediaTab === 'audio' ? '/class/audio' : '/class'
    void classesRouteLoader(mediaTab, path)
      .then((result) => {
        if (!cancelled) setBootstrap(result)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [mediaTab])

  return (
    <AppErrorBoundary scope="Class">
      <ClassesScreen bootstrap={bootstrap} />
    </AppErrorBoundary>
  )
}
