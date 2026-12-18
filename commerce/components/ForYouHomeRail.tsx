import { useEffect, useState } from 'react'

import { CommerceSection } from '~/commerce/components/CommerceSection'
import { ListingCarouselRow } from '~/commerce/components/ListingCarouselRow'
import {
  fetchForYouListings,
  listingCardsFromHomeCache,
} from '~/commerce/lib/listing-recommendations'
import type { ListingSummary } from '~/commerce/lib/commerce'
import { PageSection } from '~/components/layout'
import { peekAppCache } from '~/lib/cache/app-cache'
import { CACHE_KEYS } from '~/lib/bootstrap/cache-keys'
import { commerceRoutes } from '~/lib/routes'
import { useSupabase } from '~/providers/SupabaseProvider'

function seedForYouListings(limit: number): ListingSummary[] {
  const fromHome = listingCardsFromHomeCache('', limit)
  if (fromHome.length) return fromHome
  const featured = peekAppCache<{ items: ListingSummary[] }>(CACHE_KEYS.listingFeed('featured'))
  if (featured?.items?.length) return featured.items.slice(0, limit)
  const trending = peekAppCache<{ items: ListingSummary[] }>(CACHE_KEYS.listingFeed('trending'))
  return trending?.items?.slice(0, limit) ?? []
}

export function ForYouHomeRail({ inset = false }: { inset?: boolean }) {
  const { user } = useSupabase()
  const [listings, setListings] = useState<ListingSummary[]>(() => seedForYouListings(12))

  useEffect(() => {
    let active = true
    void fetchForYouListings(12).then((items) => {
      if (active && items.length) setListings(items)
    })
    return () => {
      active = false
    }
  }, [user?.id])

  if (!listings.length) return null

  const body = (
    <CommerceSection
      title="For you"
      subtitle="Ranked from what you browse, buy, and save"
      actionLabel="See more"
      actionHref={commerceRoutes.browse('featured')}
    >
      <ListingCarouselRow listings={listings} />
    </CommerceSection>
  )

  return inset ? <PageSection>{body}</PageSection> : body
}
