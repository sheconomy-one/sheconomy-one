import { useEffect, useMemo } from 'react'

import { prefetchListingCardImages } from '~/commerce/lib/images/prefetch-listing-images'
import { ScrollView, XStack, YStack } from '~/components/ui/chrome'
import type { ListingSummary } from '~/lib/supabase/commerce'
import { useAppLayout } from '~/hooks/useAppLayout'
import { hasListingImages } from '~/lib/listing-images'

import { ListingCard } from '~/commerce/components/ListingCard'

type ListingCarouselRowProps = {
  listings: ListingSummary[]
  compact?: boolean
}

/** Horizontal listing row for product detail recommendations. */
export function ListingCarouselRow({ listings, compact = true }: ListingCarouselRowProps) {
  const { listingCardWidth: cardWidth } = useAppLayout()
  const visible = useMemo(
    () => listings.filter((listing) => hasListingImages(listing.image_urls, listing.image_url)),
    [listings],
  )

  useEffect(() => {
    prefetchListingCardImages(visible)
  }, [visible])

  if (!visible.length) return null

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ flexGrow: 0 }}
      contentContainerStyle={{ flexGrow: 0, alignItems: 'stretch' }}
    >
      <XStack gap="$3" paddingRight="$4" alignItems="stretch">
        {visible.map((listing) => (
          <YStack key={listing.id} width={cardWidth} flexShrink={0}>
            <ListingCard listing={listing} compact={compact} />
          </YStack>
        ))}
      </XStack>
    </ScrollView>
  )
}
