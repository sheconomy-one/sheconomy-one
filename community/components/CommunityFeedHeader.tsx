import { lazy, Suspense, useMemo } from 'react'

import { FeedComposer } from '~/community/components/FeedComposer'
import { FeedFilterChips } from '~/community/components/FeedFilterChips'
import { FeedSortBar, type FeedSort } from '~/community/components/FeedSortBar'
import { StoriesStrip } from '~/community/components/StoriesStrip'
import type { FeedContentFilter } from '~/community/lib/community'
import { AppLink } from '~/components/navigation/AppLink'
import {
  Icons,
  Text,
  XStack,
  YStack,
} from '~/components/ui/chrome'
import { useAppLayout } from '~/hooks/useAppLayout'
import { useProfile } from '~/hooks/useProfile'
import { communityRoutes } from '~/lib/routes'
import { useCommunityUi } from '~/community/lib/community-theme'

const CommunityFeedForYou = lazy(() =>
  import('~/community/components/CommunityFeedForYou').then((module) => ({
    default: module.CommunityFeedForYou,
  })),
)

type CommunityFeedHeaderProps = {
  contentFilter: FeedContentFilter | null
  sort: FeedSort
  onContentFilterChange: (value: FeedContentFilter | null) => void
  onSortChange: (value: FeedSort) => void
}

export function CommunityFeedHeader({
  contentFilter,
  sort,
  onContentFilterChange,
  onSortChange,
}: CommunityFeedHeaderProps) {
  const forYou = useMemo(
    () => (
      <Suspense fallback={null}>
        <CommunityFeedForYou />
      </Suspense>
    ),
    [],
  )

  return (
    <YStack gap="$3" width="100%" paddingBottom="$2">
      <StoriesStrip />
      {forYou}
      <FeedComposer />
      <NativeAdsManagerEntry />
      <FeedFilterChips value={contentFilter} onChange={onContentFilterChange} />
      <FeedSortBar value={sort} onChange={onSortChange} />
    </YStack>
  )
}

function NativeAdsManagerEntry() {
  const communityUi = useCommunityUi()
  const { hasSideRails } = useAppLayout()
  const { isAuthenticated } = useProfile()
  if (hasSideRails || !isAuthenticated) return null

  return (
    <AppLink href={communityRoutes.ads} asChild>
      <XStack
        alignItems="center"
        justifyContent="space-between"
        gap="$3"
        padding="$3"
        borderRadius="$4"
        borderWidth={1}
        borderColor={communityUi.border}
        backgroundColor={communityUi.cardBg}
        cursor="pointer"
      >
        <XStack alignItems="center" gap="$3" flex={1} minWidth={0}>
          <Icons.Megaphone size={18} color={communityUi.brand} />
          <YStack flex={1} minWidth={0} gap={2}>
            <Text fontSize={14} fontWeight="700" color={communityUi.text}>
              Ads Manager
            </Text>
            <Text fontSize={12} color={communityUi.textMuted} numberOfLines={1}>
              Boost posts, track results, pause or resume campaigns
            </Text>
          </YStack>
        </XStack>
        <Text fontSize={13} fontWeight="700" color={communityUi.brand}>
          Open
        </Text>
      </XStack>
    </AppLink>
  )
}
