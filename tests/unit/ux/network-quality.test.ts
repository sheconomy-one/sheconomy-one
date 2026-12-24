import { describe, expect, it } from 'vitest'

import {
  qualityFromNetInfo,
  shouldSkipBackgroundPrefetch,
} from '~/lib/connectivity/network-quality'

describe('qualityFromNetInfo', () => {
  it('is offline when the link is down', () => {
    expect(qualityFromNetInfo({ type: 'wifi' }, false)).toBe('offline')
  })

  it('treats wifi and ethernet as fast', () => {
    expect(qualityFromNetInfo({ type: 'wifi' }, true)).toBe('fast')
    expect(qualityFromNetInfo({ type: 'ethernet' }, true)).toBe('fast')
  })

  it('treats 4G and 5G as moderate so first paint keeps bandwidth', () => {
    expect(
      qualityFromNetInfo({ type: 'cellular', details: { cellularGeneration: '4g' } }, true),
    ).toBe('moderate')
    expect(
      qualityFromNetInfo({ type: 'cellular', details: { cellularGeneration: '5g' } }, true),
    ).toBe('moderate')
  })

  it('treats 3G, 2G, and unknown cellular as slow', () => {
    expect(
      qualityFromNetInfo({ type: 'cellular', details: { cellularGeneration: '3g' } }, true),
    ).toBe('slow')
    expect(
      qualityFromNetInfo({ type: 'cellular', details: { cellularGeneration: '2g' } }, true),
    ).toBe('slow')
    expect(qualityFromNetInfo({ type: 'cellular' }, true)).toBe('slow')
  })

  it('skips background prefetch on slow and offline links', () => {
    expect(shouldSkipBackgroundPrefetch('slow')).toBe(true)
    expect(shouldSkipBackgroundPrefetch('offline')).toBe(true)
    expect(shouldSkipBackgroundPrefetch('moderate')).toBe(false)
    expect(shouldSkipBackgroundPrefetch('fast')).toBe(false)
  })
})
