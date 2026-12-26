import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  clearStaleChunkReloadGuard,
  isStaleChunkError,
  recoverStaleChunk,
} from '~/lib/platform/recover-stale-chunk'

describe('stale chunk recovery', () => {
  const reload = vi.fn()
  const store = new Map<string, string>()

  beforeEach(() => {
    store.clear()
    reload.mockReset()
    vi.stubGlobal('sessionStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value)
      },
      removeItem: (key: string) => {
        store.delete(key)
      },
    })
    vi.stubGlobal('window', {
      location: { reload },
      addEventListener: vi.fn(),
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('recognizes missing deploy chunks', () => {
    expect(
      isStaleChunkError(
        new TypeError(
          'Failed to fetch dynamically imported module: https://www.sheconomy.in/assets/index_ssr-CUT5FPCa.js',
        ),
      ),
    ).toBe(true)
    expect(isStaleChunkError(new Error('network down'))).toBe(false)
  })

  it('reloads once, then waits before trying again', () => {
    const error = new TypeError('Failed to fetch dynamically imported module: /assets/route.js')
    expect(recoverStaleChunk(error)).toBe(true)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(recoverStaleChunk(error)).toBe(false)
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('clears the guard after a healthy paint', () => {
    const error = new TypeError('Failed to fetch dynamically imported module: /assets/route.js')
    expect(recoverStaleChunk(error)).toBe(true)
    clearStaleChunkReloadGuard()
    expect(recoverStaleChunk(error)).toBe(true)
    expect(reload).toHaveBeenCalledTimes(2)
  })
})
