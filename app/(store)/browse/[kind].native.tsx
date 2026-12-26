import { useCallback } from 'react'
import { useParams } from 'one'

import { browseLoader } from '~/commerce/lib/browse-loader'
import { BrowseScreen } from '~/commerce/screens/BrowseScreen'
import { CardGridSkeleton, YStack } from '~/components/ui/chrome'
import { useNativeLoader } from '~/hooks/useNativeLoader'

export default function BrowseKindNativePage() {
  const { kind } = useParams<{ kind: string }>()
  const loader = useCallback(
    () =>
      browseLoader({
        params: { kind: kind ?? '' },
        path: `/browse/${kind ?? ''}`,
      } as Parameters<typeof browseLoader>[0]),
    [kind],
  )
  const { data, loading } = useNativeLoader(loader, {
    cacheKey: kind ? `route:browse:${kind}` : undefined,
  })

  if (loading && !data) {
    return (
      <YStack width="100%" padding="$4">
        <CardGridSkeleton count={6} />
      </YStack>
    )
  }

  return <BrowseScreen initialPage={data} />
}
