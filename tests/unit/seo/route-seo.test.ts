import { describe, expect, it } from 'vitest'

import { resolveRouteSeo } from '~/lib/seo/seo'

describe('route SEO defaults', () => {
  it('titles public marketing and catalog aliases', () => {
    expect(resolveRouteSeo('/sellerlanding').title).toBe('Sell on SHEconomy')
    expect(resolveRouteSeo('/following').title).toBe('Shops You Follow')
    expect(resolveRouteSeo('/wallet').title).toBe('Wallet')
    expect(resolveRouteSeo('/rewards').title).toBe('Rewards')
    expect(resolveRouteSeo('/cowork').canonicalPath).toBe('/co-work')
    expect(resolveRouteSeo('/blogs').canonicalPath).toBe('/blog')
    expect(resolveRouteSeo('/class').title).toBe('Classes')
    expect(resolveRouteSeo('/class/video').title).toBe('Video Classes')
    expect(resolveRouteSeo('/shop').title).toBe('Discover Shops')
    expect(resolveRouteSeo('/shop').canonicalPath).toBe('/shops')
    expect(resolveRouteSeo('/wishlist').canonicalPath).toBe('/favorites')
    expect(resolveRouteSeo('/listing').title).toBe(resolveRouteSeo('/').title)
  })

  it('does not treat unknown paths as the home page', () => {
    const seo = resolveRouteSeo('/this-route-does-not-exist-xyz')
    expect(seo.title).toBe('Page Not Found')
    expect(seo.noindex).toBe(true)
  })
})
