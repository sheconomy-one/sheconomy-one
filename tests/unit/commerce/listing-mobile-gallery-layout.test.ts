import { describe, expect, it } from 'vitest'

import {
  listingMobileGalleryHeight,
  usesListingStickyBuyBar,
  usesListingTwoColumnLayout,
} from '~/commerce/lib/listing-mobile-gallery-layout'

describe('listing mobile gallery layout', () => {
  it('keeps a square gallery on phones', () => {
    expect(listingMobileGalleryHeight(430, 932)).toBeNull()
  })

  it('caps the iPad gallery so the product title stays on screen', () => {
    const landscape = listingMobileGalleryHeight(1366, 1024)
    expect(landscape).toBeGreaterThanOrEqual(280)
    expect(landscape).toBeLessThanOrEqual(520)
    expect(landscape).toBeLessThan(1024 * 0.6)

    const portrait = listingMobileGalleryHeight(1024, 1366)
    expect(portrait).toBe(520)
  })

  it('pins purchase actions on native tablets that use the two-column page', () => {
    expect(usesListingTwoColumnLayout(false, true, 1366)).toBe(true)
    expect(usesListingStickyBuyBar(false, true, 1366)).toBe(true)
    expect(usesListingStickyBuyBar(false, true, 430)).toBe(true)
    expect(usesListingStickyBuyBar(true, false, 1280)).toBe(false)
  })
})
