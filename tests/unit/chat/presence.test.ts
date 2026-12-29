import { describe, expect, it } from 'vitest'

import { isPresenceOnline, PRESENCE_STALE_MS } from '~/chat/lib/presence'

describe('isPresenceOnline', () => {
  const now = Date.parse('2026-12-29T07:00:00Z')
  const ago = (ms: number) => new Date(now - ms).toISOString()

  it('accepts a recent heartbeat', () => {
    expect(isPresenceOnline(true, ago(30_000), now)).toBe(true)
  })

  it('ignores stale or missing flags', () => {
    expect(isPresenceOnline(true, ago(PRESENCE_STALE_MS + 1), now)).toBe(false)
    expect(isPresenceOnline(true, null, now)).toBe(false)
    expect(isPresenceOnline(false, ago(0), now)).toBe(false)
  })
})
