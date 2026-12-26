import { describe, expect, it } from 'vitest'

describe('web feed cache paint gate', () => {
  it('keeps the first web document from painting cache, then allows it after hydrate', async () => {
    const g = globalThis as { window?: unknown }
    const previousWindow = g.window
    g.window = previousWindow ?? {}

    const { canPaintFeedCache, markWebAppHydrated } = await import('~/lib/cache/web-hydrate')
    expect(canPaintFeedCache()).toBe(false)
    markWebAppHydrated()
    expect(canPaintFeedCache()).toBe(true)

    if (previousWindow === undefined) delete g.window
  })
})
