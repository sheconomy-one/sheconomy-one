import { describe, expect, it } from 'vitest'

import {
  slimStorefrontListingMetadata,
  slimStorefrontListingSummary,
} from '../../lib/listing/listing-storefront-metadata'

describe('slimStorefrontListingMetadata', () => {
  it('keeps sale and fulfillment keys and drops migration blobs', () => {
    expect(
      slimStorefrontListingMetadata({
        sale_price: 199,
        allow_preorder: true,
        processing_days_min: 2,
        api_responses: { huge: 'x'.repeat(200) },
        review_injection: { reviews: [1, 2, 3] },
        seo_data: { title: 'ignored on cards' },
      }),
    ).toEqual({
      sale_price: 199,
      allow_preorder: true,
      processing_days_min: 2,
    })
  })

  it('returns null for empty or non-object metadata', () => {
    expect(slimStorefrontListingMetadata(null)).toBeNull()
    expect(slimStorefrontListingMetadata({ api_responses: {} })).toBeNull()
  })

  it('slims a listing summary without touching card fields', () => {
    const slim = slimStorefrontListingSummary({
      id: '1',
      title: 'Bag',
      listing_metadata: { sale_price: 10, api_responses: { n: 1 } },
    })
    expect(slim.id).toBe('1')
    expect(slim.title).toBe('Bag')
    expect(slim.listing_metadata).toEqual({ sale_price: 10 })
  })
})
