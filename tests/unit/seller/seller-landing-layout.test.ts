import { describe, expect, it } from 'vitest'

import {
  sellerLandingBenefitCardWidth,
  sellerLandingBenefitColumns,
  sellerLandingIsWideLayout,
} from '~/components/seller-landing/seller-landing-layout'

describe('seller landing compact layout', () => {
  it('uses one column on phones and two on middle widths', () => {
    expect(sellerLandingBenefitColumns(390, false)).toBe(1)
    expect(sellerLandingBenefitColumns(768, false)).toBe(2)
    expect(sellerLandingBenefitColumns(980, false)).toBe(2)
    expect(sellerLandingBenefitColumns(1280, true)).toBe(3)
  })

  it('keeps benefit cards wide enough to read on a phone', () => {
    expect(sellerLandingBenefitCardWidth(390, 1, 16)).toBe('100%')
    expect(sellerLandingBenefitCardWidth(768, 2, 20)).toBeGreaterThanOrEqual(240)
    expect(sellerLandingBenefitCardWidth(980, 2, 16)).toBeGreaterThanOrEqual(240)
    expect(Number(sellerLandingBenefitCardWidth(768, 2, 20)) * 2 + 16).toBeLessThanOrEqual(728)
  })

  it('keeps native and middle web on the compact layout', () => {
    expect(sellerLandingIsWideLayout(true, 1280)).toBe(false)
    expect(sellerLandingIsWideLayout(false, 390)).toBe(false)
    expect(sellerLandingIsWideLayout(false, 980)).toBe(false)
    expect(sellerLandingIsWideLayout(false, 1021)).toBe(true)
  })
})
