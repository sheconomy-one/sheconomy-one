import { describe, expect, it } from 'vitest'

import {
  readSsrMemoryCache,
  SSR_MEMORY_CACHE_TTL_MS,
  writeSsrMemoryCache,
} from '../../lib/ssr/ssr-memory-cache'

describe('ssr memory cache', () => {
  it('returns a fresh hit and marks expired entries stale', () => {
    const fresh = writeSsrMemoryCache({ ok: true })
    expect(readSsrMemoryCache(fresh, (value) => value.ok)).toEqual({
      result: { ok: true },
      stale: false,
    })

    const stale = { at: Date.now() - SSR_MEMORY_CACHE_TTL_MS - 1, result: { ok: true } }
    expect(readSsrMemoryCache(stale, (value) => value.ok)?.stale).toBe(true)
  })

  it('ignores empty cache entries', () => {
    expect(readSsrMemoryCache(undefined, () => true)).toBeNull()
    expect(readSsrMemoryCache(writeSsrMemoryCache({ ok: false }), (value) => value.ok)).toBeNull()
  })
})
