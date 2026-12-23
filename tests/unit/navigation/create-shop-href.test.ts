import { describe, expect, it } from 'vitest'

import { commerceRoutes, routes } from '~/lib/routes'
import { createShopHomeHref } from '~/commerce/lib/create-shop-home'
import { resolvePostOnboardingHref } from '~/features/auth/services/onboarding'

describe('create shop href', () => {
  it('sends every create-shop entry to seller landing', () => {
    expect(String(commerceRoutes.createShop)).toBe('/sellerlanding?apply=1')
    expect(String(routes.createShop)).toBe('/sellerlanding?apply=1')
    expect(String(createShopHomeHref())).toBe('/sellerlanding?apply=1')
    expect(resolvePostOnboardingHref(['selling'])).toBe('/sellerlanding?apply=1')
  })
})
