import { describe, expect, it } from 'vitest'

import { keepAlivePath } from '~/lib/navigation/keep-alive-route'

describe('keepAlivePath', () => {
  it('keeps product-root tabs and ignores nested screens', () => {
    expect(keepAlivePath('/')).toBe('/')
    expect(keepAlivePath('')).toBe('/')
    expect(keepAlivePath('/community')).toBe('/community')
    expect(keepAlivePath('/community/')).toBe('/community')
    expect(keepAlivePath('/chat')).toBe('/chat')
    expect(keepAlivePath('/class')).toBeNull()
    expect(keepAlivePath('/co-work')).toBe('/co-work')
    expect(keepAlivePath('/community/network')).toBeNull()
    expect(keepAlivePath('/listing')).toBe('/')
    expect(keepAlivePath('/listing/silk-saree')).toBeNull()
    expect(keepAlivePath('/profile')).toBeNull()
  })
})
