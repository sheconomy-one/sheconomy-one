import { AppErrorBoundary } from '~/components/AppErrorBoundary'
import { fetchCommunityFeedPage } from '~/community/lib/community'
import { CommunityFeedScreen } from '~/community/screens/CommunityFeedScreen'
import { FeedPostSkeleton, YStack } from '~/components/ui/chrome'
import { useNativeLoader } from '~/hooks/useNativeLoader'
import { CACHE_KEYS } from '~/lib/bootstrap/cache-keys'

export default function CommunityNativePage() {
  const { data, loading } = useNativeLoader(() => fetchCommunityFeedPage(0), {
    cacheKey: `${CACHE_KEYS.community}:recent`,
  })

  return (
    <AppErrorBoundary scope="Community">
      {loading && !data ? (
        <YStack width="100%" padding="$4">
          <FeedPostSkeleton />
        </YStack>
      ) : (
        <CommunityFeedScreen initialPage={data} />
      )}
    </AppErrorBoundary>
  )
}
