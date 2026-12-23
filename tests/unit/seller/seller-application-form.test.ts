import { describe, expect, it } from 'vitest'

import {
  SELLER_LANDING_APPLY_HREF,
  resolveSellerApplicationStep,
  sellerApplyRequested,
} from '~/components/seller-landing/seller-application-form'
import { isSellerLandingPath } from '~/lib/routes'

describe('seller application form intent', () => {
  it('opens from apply query, hash, and seller landing paths', () => {
    expect(String(SELLER_LANDING_APPLY_HREF)).toBe('/sellerlanding?apply=1')
    expect(sellerApplyRequested('?apply=1')).toBe(true)
    expect(sellerApplyRequested('', '#seller-application-form')).toBe(true)
    expect(sellerApplyRequested('?foo=1')).toBe(false)
    expect(sellerApplyRequested('apply=1')).toBe(true)
    expect(isSellerLandingPath('/sellerlanding?apply=1')).toBe(true)
  })

  it('requires auth, then human verification, then shop or listing', () => {
    expect(
      resolveSellerApplicationStep({
        isAuthenticated: false,
        hasShop: false,
        isHumanVerified: false,
      }),
    ).toBe(1)
    expect(
      resolveSellerApplicationStep({
        isAuthenticated: true,
        hasShop: false,
        isHumanVerified: false,
      }),
    ).toBe(2)
    expect(
      resolveSellerApplicationStep({
        isAuthenticated: true,
        hasShop: true,
        isHumanVerified: false,
      }),
    ).toBe(2)
    expect(
      resolveSellerApplicationStep({
        isAuthenticated: true,
        hasShop: false,
        isHumanVerified: true,
      }),
    ).toBe(3)
    expect(
      resolveSellerApplicationStep({
        isAuthenticated: true,
        hasShop: true,
        isHumanVerified: true,
      }),
    ).toBe(4)
  })
})
