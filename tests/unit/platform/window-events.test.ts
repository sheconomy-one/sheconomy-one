import { afterEach, describe, expect, it, vi } from 'vitest'

import { canUseWindowEventListeners } from '~/lib/platform/window-events'

describe('canUseWindowEventListeners', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('is false when a native window has no addEventListener', () => {
    vi.stubGlobal('window', { location: { href: 'sheconomy://' } })
    expect(canUseWindowEventListeners()).toBe(false)
  })

  it('is true when addEventListener is a function', () => {
    vi.stubGlobal('window', { addEventListener: vi.fn() })
    expect(canUseWindowEventListeners()).toBe(true)
  })
})
