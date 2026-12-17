import { describe, expect, it, vi } from 'vitest'

vi.mock('react-native', () => ({
  StyleSheet: { create: (styles: unknown) => styles },
  Platform: { OS: 'web' },
}))
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }))
vi.mock('~/components/navigation/AppLink', () => ({ AppLink: () => null }))
vi.mock('~/components/ui', () => ({}))
vi.mock('~/hooks/useAppLayout', () => ({ useAppLayout: () => ({}) }))
vi.mock('~/lib/theme/useAppUi', () => ({ useAppUi: () => ({}) }))
vi.mock('~/lib/theme/motion', () => ({ motion: {} }))
vi.mock('~/lib/platform/feedback', () => ({ feedback: {} }))
vi.mock('~/lib/theme/useThemedShadowStyle', () => ({ useThemedShadowStyle: () => ({}) }))
vi.mock('~/lib/platform/open-in-app', () => ({
  ANDROID_PLAY_STORE_URL: '',
  IOS_APP_STORE_URL: '',
}))

import { buildHomeHeroSlides } from '~/commerce/components/HomeHeroSlider'
import type { CommerceStats } from '~/commerce/lib/commerce'

const EMPTY_STATS: CommerceStats = {
  total_active_listings: 0,
  shops_with_listings: 0,
  total_featured_listings: 0,
  new_listings_this_week: 0,
  physical_listings: 0,
  digital_listings: 0,
}

describe('home hero slides', () => {
  it('uses count-free copy while marketplace bootstrap data is loading', () => {
    const slides = buildHomeHeroSlides(EMPTY_STATS, {
      includeMarketplaceStats: false,
    })

    expect(slides.find(({ id }) => id === 'shops')?.subtitle).toBe(
      'Discover unique storefronts on SHEconomy',
    )
    expect(slides.find(({ id }) => id === 'physical')?.subtitle).toBe(
      'Shop physical products ready to ship across India',
    )
    expect(slides.find(({ id }) => id === 'digital')?.subtitle).toBe(
      'Explore digital goods for instant access',
    )
    expect(slides.some(({ subtitle }) => subtitle.includes('0'))).toBe(false)
  })

  it('preserves marketplace counts when bootstrap data is available', () => {
    const slides = buildHomeHeroSlides({
      ...EMPTY_STATS,
      shops_with_listings: 12,
      physical_listings: 34,
      digital_listings: 56,
    })

    expect(slides.find(({ id }) => id === 'shops')?.subtitle).toContain('12 unique storefronts')
    expect(slides.find(({ id }) => id === 'physical')?.subtitle).toContain('34 listings')
    expect(slides.find(({ id }) => id === 'digital')?.subtitle).toContain('56 digital listings')
  })
})
