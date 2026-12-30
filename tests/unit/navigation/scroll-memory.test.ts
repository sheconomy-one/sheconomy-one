import { afterEach, describe, expect, it, vi } from 'vitest'

import { clearScrollMemory, recallScroll, rememberScroll } from '~/lib/navigation/scroll-memory'

describe('scroll memory', () => {
  const store = new Map<string, string>()

  afterEach(() => {
    clearScrollMemory()
    store.clear()
    vi.unstubAllGlobals()
  })

  it('restores the last offset for a remounted path', () => {
    vi.stubGlobal('sessionStorage', {
      get length() {
        return store.size
      },
      key: (index: number) => [...store.keys()][index] ?? null,
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value)
      },
      removeItem: (key: string) => {
        store.delete(key)
      },
    })

    rememberScroll('/', 1840)
    rememberScroll('/community', 220)
    expect(recallScroll('/')).toBe(1840)
    expect(recallScroll('/community')).toBe(220)
  })

  it('clears every remembered offset so crash recovery starts at the top', () => {
    vi.stubGlobal('sessionStorage', {
      get length() {
        return store.size
      },
      key: (index: number) => [...store.keys()][index] ?? null,
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value)
      },
      removeItem: (key: string) => {
        store.delete(key)
      },
    })

    rememberScroll('/co-work', 960)
    clearScrollMemory()
    expect(recallScroll('/co-work')).toBe(0)
    expect(store.size).toBe(0)
  })
})
