import { useEffect, useMemo, type CSSProperties } from 'react'
import { Platform } from 'react-native'

import { prefetchListingCardImages } from '~/commerce/lib/images/prefetch-listing-images'
import { XStack, YStack } from '~/components/ui/chrome'
import { useDeferredReveal } from '~/hooks/useDeferredReveal'
import { useOptionalMarketplacePersonalization } from '~/commerce/context/MarketplacePersonalizationContext'
import { hasListingImages } from '~/lib/listing-images'
import type { ListingSummary } from '~/lib/supabase/commerce'

import { ListingCard } from '~/commerce/components/ListingCard'
import { SponsoredListingCard } from '~/commerce/components/SponsoredListingCard'
import {
  mixSponsoredPlacements,
  type SponsoredCommerceItem,
} from '~/commerce/hooks/useSponsoredCommerce'

type ListingGridProps = {
  listings: ListingSummary[]
  columns?: 2 | 3 | 4 | 5 | 6
  compact?: boolean
  personalize?: boolean
  /** Saved collections: show every listing in the given order. */
  keepAll?: boolean
  showQuickAdd?: boolean
  /**
   * How many organic cards (from the start) get LCP-priority images.
   * Keep low (0–2) so grids don't drown the page LCP candidate.
   */
  priorityCount?: number
  /**
   * Web first paint: render this many mixed cards, then idle-mount the rest.
   * SSR and the first client paint must stay in sync.
   */
  firstPaintCount?: number
  /** Forwarded to each organic card (e.g. close SHERPA then navigate). */
  onOpenListing?: (listing: ListingSummary) => void
  sponsoredItems?: SponsoredCommerceItem[]
  onSponsoredEvent?: (
    item: SponsoredCommerceItem,
    event: 'impression' | 'click',
  ) => void
}

const GRID_GAP = 16

/**
 * Slot width as a share of the row.
 *
 * Floored so `columns` slots can never add up past 100% once Yoga rounds to
 * device pixels — a fraction over and the last card of every row wraps.
 */
function slotWidthForColumns(columns: 2 | 3 | 4 | 5 | 6) {
  return `${Math.floor((100 / columns) * 1000) / 1000}%` as const
}

/**
 * Gutter carried inside each slot, so the row stays flush with the page gutters
 * while every card keeps the same width: the shares add up to one `GRID_GAP`
 * between neighbours and none at the row edges.
 */
function slotInsets(indexInRow: number, columns: number) {
  return {
    paddingLeft: (indexInRow * GRID_GAP) / columns,
    paddingRight: ((columns - 1 - indexInRow) * GRID_GAP) / columns,
  }
}

/**
 * Responsive listing grid for page-scroll hosts (Home, browse, shop).
 *
 * Web uses a plain CSS Grid `div` so host height always includes every row —
 * Tamagui/Yoga `flexWrap` (and even `display:grid` on a YStack) can under-measure
 * wrapped rows and park the commerce footer mid-grid over product cards.
 *
 * Native keeps percentage slots with the gutter as slot padding.
 *
 * Do not nest a non-scrolling FlashList here — FlashList under-measures inside
 * parent ScrollViews and leaves large blank regions under the first row.
 */
export function ListingGrid({
  listings,
  columns = 5,
  compact,
  personalize = true,
  keepAll = false,
  showQuickAdd,
  priorityCount = 0,
  firstPaintCount,
  onOpenListing,
  sponsoredItems = [],
  onSponsoredEvent,
}: ListingGridProps) {
  const marketplace = useOptionalMarketplacePersonalization()
  const { revealed, placeholderRef } = useDeferredReveal(!!firstPaintCount)

  const visibleListings = useMemo(() => {
    if (keepAll) return listings
    const filtered = listings.filter((listing) =>
      hasListingImages(listing.image_urls, listing.image_url),
    )

    if (!personalize || !marketplace) return filtered
    return marketplace.personalizeListings(filtered, { sort: true })
  }, [keepAll, listings, marketplace, personalize])

  useEffect(() => {
    prefetchListingCardImages(visibleListings)
  }, [visibleListings])

  const mixedListings = useMemo(
    () =>
      mixSponsoredPlacements(
        visibleListings,
        sponsoredItems.filter(
          (item): item is Extract<SponsoredCommerceItem, { kind: 'listing' }> =>
            item.kind === 'listing',
        ),
        {
          getOrganicId: (listing) => listing.id,
          getSponsoredId: (item) => item.entityId,
          after: 6,
          every: 12,
          maxSponsored: 2,
        },
      ),
    [sponsoredItems, visibleListings],
  )

  const priorityByKey = useMemo(() => {
    const flags = new Map<string, boolean>()
    let organicIndex = 0
    for (const entry of mixedListings) {
      if (entry.kind !== 'organic') continue
      flags.set(entry.key, organicIndex < priorityCount)
      organicIndex += 1
    }
    return flags
  }, [mixedListings, priorityCount])

  if (Platform.OS === 'web') {
    const gridStyle: CSSProperties = {
      display: 'grid',
      gap: GRID_GAP,
      width: '100%',
      alignContent: 'start',
    }
    const paintCount =
      typeof firstPaintCount === 'number' && firstPaintCount > 0
        ? firstPaintCount
        : mixedListings.length
    const firstPaint = mixedListings.slice(0, paintCount)
    const rest = mixedListings.slice(paintCount)
    const renderEntry = (entry: (typeof mixedListings)[number]) => (
      <div key={entry.key} style={{ width: '100%', minWidth: 0 }}>
        {entry.kind === 'organic' ? (
          <ListingCard
            listing={entry.item}
            compact={compact}
            showQuickAdd={showQuickAdd}
            priority={priorityByKey.get(entry.key) === true}
            onOpen={onOpenListing}
          />
        ) : (
          <SponsoredListingCard
            item={entry.item}
            compact={compact}
            onImpression={(item) => onSponsoredEvent?.(item, 'impression')}
            onClick={(item) => onSponsoredEvent?.(item, 'click')}
          />
        )}
      </div>
    )
    return (
      <div data-listing-grid="true" style={gridStyle}>
        {firstPaint.map(renderEntry)}
        {rest.length > 0 ? (
          revealed ? (
            rest.map(renderEntry)
          ) : (
            <div
              ref={placeholderRef}
              data-grid-placeholder="true"
              style={{
                gridColumn: '1 / -1',
                width: '100%',
                minHeight: Math.ceil(rest.length / 2) * 280,
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gap: GRID_GAP,
              }}
            >
              {rest.slice(0, 4).map((entry) => (
                <div
                  key={`ph-${entry.key}`}
                  style={{
                    width: '100%',
                    aspectRatio: '4 / 5',
                    borderRadius: 18,
                    background: 'rgba(244, 214, 224, 0.55)',
                  }}
                />
              ))}
            </div>
          )
        ) : null}
      </div>
    )
  }

  // Explicit rows — Tamagui/Yoga flexWrap under-measures wrapped height and
  // leaves a blank region under the first product row on Android and iOS.
  const rows: (typeof mixedListings)[] = []
  for (let i = 0; i < mixedListings.length; i += columns) {
    rows.push(mixedListings.slice(i, i + columns))
  }

  return (
    <YStack width="100%" gap={GRID_GAP}>
      {rows.map((row, rowIndex) => (
        <XStack key={row[0]?.key ?? `row-${rowIndex}`} width="100%" alignItems="stretch">
          {row.map((entry, indexInRow) => (
            <XStack
              key={entry.key}
              width={slotWidthForColumns(columns)}
              minWidth={0}
              {...slotInsets(indexInRow, columns)}
            >
              {entry.kind === 'organic' ? (
                <ListingCard
                  listing={entry.item}
                  compact={compact}
                  showQuickAdd={showQuickAdd}
                  priority={priorityByKey.get(entry.key) === true}
                  onOpen={onOpenListing}
                />
              ) : (
                <SponsoredListingCard
                  item={entry.item}
                  compact={compact}
                  onImpression={(item) => onSponsoredEvent?.(item, 'impression')}
                  onClick={(item) => onSponsoredEvent?.(item, 'click')}
                />
              )}
            </XStack>
          ))}
          {row.length < columns
            ? Array.from({ length: columns - row.length }, (_, padIndex) => (
                <XStack
                  key={`pad-${rowIndex}-${padIndex}`}
                  width={slotWidthForColumns(columns)}
                  minWidth={0}
                />
              ))
            : null}
        </XStack>
      ))}
    </YStack>
  )
}
