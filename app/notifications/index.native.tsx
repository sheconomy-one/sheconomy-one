import { useCallback } from 'react'

import { RequireAuth } from '~/components/auth/RequireAuth'
import { NotificationsScreen } from '~/community/screens/NotificationsScreen'
import { fetchNotifications } from '~/community/lib/notifications'
import { FeedPostSkeleton, YStack } from '~/components/ui/chrome'
import { useNativeLoader } from '~/hooks/useNativeLoader'
import { CACHE_KEYS } from '~/lib/bootstrap/cache-keys'
import { writeAppCache } from '~/lib/cache/app-cache'
import { useSupabase } from '~/providers/SupabaseProvider'

type NotificationsCache = {
  items: Awaited<ReturnType<typeof fetchNotifications>>['items']
  hasMore: boolean
  error: string | null
}

export default function NotificationsRoute() {
  const { user } = useSupabase()
  const cacheKey = user?.id ? CACHE_KEYS.notifications(user.id) : null
  const loader = useCallback(async (): Promise<NotificationsCache> => {
    if (!user?.id) return { items: [], hasMore: false, error: null }
    const result = await fetchNotifications(user.id, 0)
    const payload = {
      items: result.items,
      hasMore: result.hasMore,
      error: result.error ?? null,
    }
    await writeAppCache(CACHE_KEYS.notifications(user.id), payload)
    return payload
  }, [user?.id])
  const { data, loading } = useNativeLoader(loader, {
    cacheKey: cacheKey ?? undefined,
  })

  return (
    <RequireAuth redirectTo="/notifications">
      {loading && !data ? (
        <YStack width="100%" padding="$4">
          <FeedPostSkeleton />
        </YStack>
      ) : (
        <NotificationsScreen />
      )}
    </RequireAuth>
  )
}
