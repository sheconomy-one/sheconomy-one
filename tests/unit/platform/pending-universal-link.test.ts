import { beforeEach, describe, expect, it, vi } from 'vitest'

const store = new Map<string, string>()

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: vi.fn(async (key: string) => store.get(key) ?? null),
    setItem: vi.fn(async (key: string, value: string) => {
      store.set(key, value)
    }),
    removeItem: vi.fn(async (key: string) => {
      store.delete(key)
    }),
  },
}))

import {
  PENDING_UNIVERSAL_LINK_TTL_MS,
  rememberUniversalLink,
  takePendingUniversalLink,
} from '~/lib/platform/pending-universal-link'

describe('pending universal link', () => {
  beforeEach(() => store.clear())

  it('returns a recently saved listing path once', async () => {
    await rememberUniversalLink('/listing/handmade-bag')
    await expect(takePendingUniversalLink()).resolves.toBe('/listing/handmade-bag')
    await expect(takePendingUniversalLink()).resolves.toBeNull()
  })

  it('ignores home and expired links', async () => {
    await rememberUniversalLink('/')
    await expect(takePendingUniversalLink()).resolves.toBeNull()

    await rememberUniversalLink('/listing/handmade-bag')
    await expect(
      takePendingUniversalLink(Date.now() + PENDING_UNIVERSAL_LINK_TTL_MS + 1),
    ).resolves.toBeNull()
  })
})
