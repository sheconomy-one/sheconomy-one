import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  isCacheableRouteResult,
  MAX_ROUTE_DISK_ENTRIES,
  nextRouteDiskIndex,
} from '~/lib/cache/route-disk-cache'
import {
  isSharedSsrCacheEnabled,
  readSharedSsrCache,
  sharedSsrCacheKey,
  writeSharedSsrCache,
} from '~/lib/ssr/shared-ssr-cache'
import { readSsrCache } from '~/lib/ssr/ssr-memory-cache'

const ENV_KEYS = ['KV_REST_API_URL', 'KV_REST_API_TOKEN', 'VERCEL_GIT_COMMIT_SHA'] as const
const saved: Record<string, string | undefined> = {}

describe('shared SSR cache', () => {
  beforeEach(() => {
    for (const key of ENV_KEYS) saved[key] = process.env[key]
    delete process.env.KV_REST_API_URL
    delete process.env.KV_REST_API_TOKEN
  })

  afterEach(() => {
    for (const key of ENV_KEYS) {
      if (saved[key] === undefined) delete process.env[key]
      else process.env[key] = saved[key]
    }
    vi.unstubAllGlobals()
  })

  it('is a silent miss when Redis is not configured', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    expect(isSharedSsrCacheEnabled()).toBe(false)
    expect(await readSharedSsrCache('home')).toBeNull()
    writeSharedSsrCache('home', { at: 1, result: { ok: true } })
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('namespaces keys by database and build', () => {
    process.env.VERCEL_GIT_COMMIT_SHA = 'abcdef1234567890'
    expect(sharedSsrCacheKey('listing:x')).toMatch(/^ssr:v1:[^:]+:abcdef123456:listing:x$/)
  })

  it('reads a shared entry into memory when the instance is cold', async () => {
    process.env.KV_REST_API_URL = 'https://redis.example.com'
    process.env.KV_REST_API_TOKEN = 'token'
    const entry = { at: Date.now(), result: { data: { id: 1 } } }
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ result: JSON.stringify(entry) }))),
    )
    const remember = vi.fn()
    const hit = await readSsrCache<{ data: unknown }>(
      undefined,
      'listing:x',
      (r) => Boolean(r.data),
      remember,
    )
    expect(hit).toEqual({ result: entry.result, stale: false })
    expect(remember).toHaveBeenCalledWith(entry)
  })

  it('treats Redis errors as a miss', async () => {
    process.env.KV_REST_API_URL = 'https://redis.example.com'
    process.env.KV_REST_API_TOKEN = 'token'
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('down'))))
    expect(await readSharedSsrCache('home')).toBeNull()
  })

  it('skips Redis for an empty shared key', async () => {
    process.env.KV_REST_API_URL = 'https://redis.example.com'
    process.env.KV_REST_API_TOKEN = 'token'
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    expect(await readSsrCache(undefined, '', () => true, vi.fn())).toBeNull()
    expect(fetchSpy).not.toHaveBeenCalled()
  })
})

describe('route disk cache', () => {
  it('only keeps good loader results', () => {
    expect(isCacheableRouteResult({ data: { id: 1 }, error: null })).toBe(true)
    expect(isCacheableRouteResult({ data: null, error: 'Listing not found' })).toBe(false)
    expect(isCacheableRouteResult({ category: {}, error: 'Could not load' })).toBe(false)
    expect(isCacheableRouteResult(null)).toBe(false)
  })

  it('keeps the most recent routes and evicts the oldest', () => {
    const full = Array.from({ length: MAX_ROUTE_DISK_ENTRIES }, (_, i) => `k${i}`)
    const { index, evicted } = nextRouteDiskIndex(full, 'new')
    expect(index[0]).toBe('new')
    expect(index).toHaveLength(MAX_ROUTE_DISK_ENTRIES)
    expect(evicted).toEqual([`k${MAX_ROUTE_DISK_ENTRIES - 1}`])
    expect(nextRouteDiskIndex(['a', 'b'], 'b').index).toEqual(['b', 'a'])
  })
})
