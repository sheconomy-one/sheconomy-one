import { AppErrorBoundary } from '~/components/AppErrorBoundary'
import { classesRouteLoader } from '~/class/lib/classes-route-loader'
import { ClassesScreen } from '~/class/screens/ClassesScreen'
import { CardGridSkeleton, YStack } from '~/components/ui/chrome'
import { useNativeLoader } from '~/hooks/useNativeLoader'
import { CACHE_KEYS } from '~/lib/bootstrap/cache-keys'

export default function ClassNativePage() {
  const { data, loading } = useNativeLoader(() => classesRouteLoader('video', '/class'), {
    cacheKey: CACHE_KEYS.classesVideo,
  })

  return (
    <AppErrorBoundary scope="Class">
      {loading && !data ? (
        <YStack width="100%" padding="$4">
          <CardGridSkeleton count={6} />
        </YStack>
      ) : (
        <ClassesScreen bootstrap={data} />
      )}
    </AppErrorBoundary>
  )
}
