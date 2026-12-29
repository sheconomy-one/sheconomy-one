import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Platform, type LayoutChangeEvent } from 'react-native'
import type { Href } from 'one'

import { Button, CardGridSkeleton, Text, YStack } from '~/components/ui/chrome'
import { useAppLayout } from '~/hooks/useAppLayout'
import { PageSection } from '~/components/layout/FullWidthLayout'
import { pressNavigate } from '~/components/navigation/AppLink'
import type { ListingFeedKind, ListingSummary, PaginatedResult } from '~/lib/supabase/commerce'
import { toUserFacingError } from '~/lib/errors/user-facing'
import { useListingFeed } from '~/commerce/hooks/useListingFeed'
import { useSponsoredCommerce } from '~/commerce/hooks/useSponsoredCommerce'
import { listingGridColumnsForWidth } from '~/lib/layout/listing-grid-columns'

import { CommerceSection } from '~/commerce/components/CommerceSection'
import { ListingGrid } from '~/commerce/components/ListingGrid'
import { LoadMoreEnd, LoadMoreSentinel } from '~/commerce/components/LoadMoreSentinel'
import { useAppUi } from '~/lib/theme/useAppUi'

type InfiniteListingSectionProps = {
  kind: ListingFeedKind
  title: string
  subtitle?: string
  actionLabel?: string
  actionHref?: Href
  shopId?: string
  enabled?: boolean
  /** Wrap in PageSection only when content exists (avoids empty home gaps). */
  inset?: boolean
  /** Defaults on for public browse grids and off for embedded/storefront grids. */
  sponsored?: boolean
  /** When true, render the grid without the section title chrome (page header owns it). */
  hideHeader?: boolean
  /** Organic cards (from start) with LCP-priority images. Default 0 when inset (home). */
  priorityCount?: number
  initialPage?: PaginatedResult<ListingSummary> | null
  prefetchNext?: boolean
  /** Bumps when the host pull-to-refresh wants this feed reloaded. */
  refreshNonce?: number
  /** Stop auto-loading after this many cards so sections below stay reachable. */
  maxItems?: number
}

export function InfiniteListingSection({
  kind,
  title,
  subtitle,
  actionLabel,
  actionHref,
  shopId,
  enabled = true,
  inset = false,
  sponsored = !inset && !shopId,
  hideHeader = false,
  priorityCount = inset ? 0 : 2,
  initialPage = null,
  prefetchNext = true,
  refreshNonce = 0,
  maxItems,
}: InfiniteListingSectionProps) {
  const ui = useAppUi()
  const { listingGridColumns: fallbackColumns } = useAppLayout()
  const [measuredColumns, setMeasuredColumns] = useState<number | null>(null)
  const gridColumns = (measuredColumns ?? fallbackColumns) as 2 | 3 | 4 | 5 | 6
  const { items, isLoading, isLoadingMore, hasMore, error, loadMore, refresh } = useListingFeed({
    kind,
    shopId,
    enabled,
    initialData: initialPage,
    prefetchNext,
  })

  const capped = maxItems != null && items.length >= maxItems
  // End on a full row so the capped grid has no ragged edge.
  const [webColumns, setWebColumns] = useState<number | null>(null)
  const rowSize = Platform.OS === 'web' ? webColumns : gridColumns
  const capCount = !capped
    ? 0
    : rowSize && rowSize <= maxItems
      ? maxItems - (maxItems % rowSize)
      : maxItems
  const shownItems = useMemo(
    () => (capped ? items.slice(0, capCount) : items),
    [capped, capCount, items],
  )

  useEffect(() => {
    if (!refreshNonce) return
    refresh()
  }, [refresh, refreshNonce])
  const sponsoredCommerce = useSponsoredCommerce({
    placement: 'commerce_browse',
    context: { keywords: [kind] },
    enabled: enabled && sponsored && !shopId,
    limit: 2,
  })

  function handleLayout(event: LayoutChangeEvent) {
    const nextWidth = event.nativeEvent.layout.width
    if (nextWidth <= 0) return
    if (Platform.OS === 'web' && maxItems != null) {
      // Mirrors the `[data-listing-grid]` auto-fill columns in app/_layout.
      const minCard = window.innerWidth >= 861 ? 200 : 156
      const next = Math.max(1, Math.floor((nextWidth + 16) / (minCard + 16)))
      setWebColumns((current) => (current === next ? current : next))
    }
    const nextColumns = listingGridColumnsForWidth(nextWidth)
    setMeasuredColumns((current) => (current === nextColumns ? current : nextColumns))
  }

  function wrap(node: ReactNode) {
    return inset ? <PageSection>{node}</PageSection> : node
  }

  if (isLoading) {
    return wrap(
      <YStack width="100%" paddingVertical="$2">
        <CardGridSkeleton count={4} />
      </YStack>,
    )
  }

  // A failed refresh or next page keeps the cards already on screen.
  const blockingError = items.length ? null : error
  const grid = (
    <YStack gap="$4" width="100%" onLayout={handleLayout}>
      {blockingError ? (
        <YStack gap="$2" paddingVertical="$3">
          <Text color={ui.textSecondary} fontSize={14}>
            {toUserFacingError(error, 'Could not load these products. Pull to refresh or try again.')}
          </Text>
          <Button tone="outline" size="$3" alignSelf="flex-start" borderRadius={999} onPress={() => refresh()}>
            Try again
          </Button>
        </YStack>
      ) : (
        <>
          <ListingGrid
            listings={shownItems}
            columns={gridColumns}
            priorityCount={priorityCount}
            firstPaintCount={inset ? 4 : undefined}
            sponsoredItems={sponsoredCommerce.items}
            onSponsoredEvent={(item, event) => void sponsoredCommerce.track(item, event)}
          />
          {capped ? (
            hasMore && actionHref ? (
              <Button
                tone="outline"
                size="$3"
                alignSelf="center"
                borderRadius={999}
                aria-label={`${actionLabel ?? 'See more'} ${title}`}
                onPress={() => pressNavigate(actionHref)}
              >
                {actionLabel ?? 'See more'}
              </Button>
            ) : hasMore ? null : (
              <LoadMoreEnd />
            )
          ) : (
            <>
              <LoadMoreSentinel
                hasMore={hasMore}
                isLoadingMore={isLoadingMore}
                onLoadMore={loadMore}
                failed={!!error}
              />
              {!hasMore ? <LoadMoreEnd /> : null}
            </>
          )}
        </>
      )}
    </YStack>
  )

  if (blockingError) {
    if (hideHeader) return wrap(grid)
    return wrap(
      <CommerceSection title={title} subtitle={subtitle}>
        {grid}
      </CommerceSection>,
    )
  }

  if (!items.length) {
    const empty = (
      <YStack gap="$2" paddingVertical="$3">
        <Text color={ui.textSecondary} fontSize={14}>
          No products to show right now.
        </Text>
        <Button tone="outline" size="$3" alignSelf="flex-start" borderRadius={999} onPress={() => refresh()}>
          Try again
        </Button>
      </YStack>
    )
    if (hideHeader) return wrap(empty)
    return wrap(
      <CommerceSection title={title} subtitle={subtitle}>
        {empty}
      </CommerceSection>,
    )
  }

  if (hideHeader) return wrap(grid)

  return wrap(
    <CommerceSection
      title={title}
      subtitle={subtitle}
      actionLabel={actionLabel}
      actionHref={actionHref}
    >
      {grid}
    </CommerceSection>,
  )
}
