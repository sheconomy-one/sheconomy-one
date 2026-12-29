import { describe, expect, it } from 'vitest'

import {
  readMetadataBoolean,
  readMetadataString,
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

describe('metadata readers', () => {
  it('fall back when a listing preview has no metadata', () => {
    expect(readMetadataBoolean(null, 'followers_only', false)).toBe(false)
    expect(readMetadataBoolean(undefined, 'allow_preorder', true)).toBe(true)
    expect(readMetadataString(null, 'expected_ship_at')).toBe('')
  })

  it('read stored boolean and string values', () => {
    expect(readMetadataBoolean({ followers_only: 'false' }, 'followers_only', true)).toBe(false)
    expect(readMetadataBoolean({ followers_only: true }, 'followers_only', false)).toBe(true)
    expect(readMetadataString({ expected_ship_at: '2027-01-01' }, 'expected_ship_at')).toBe(
      '2027-01-01',
    )
  })
})
