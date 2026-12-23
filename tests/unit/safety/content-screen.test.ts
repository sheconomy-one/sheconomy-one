import { describe, expect, it, vi } from 'vitest'

vi.mock('~/lib/ai/owned-service', () => ({ invokeOwnedAssist: vi.fn() }))

import { isHardReject } from '~/lib/safety/content-screen'

describe('text moderation gate', () => {
  it('blocks sexual content', () => {
    expect(isHardReject({ verdict: 'rejected', reasons: ['sexual'] })).toBe(true)
    expect(isHardReject({ verdict: 'rejected', reasons: ['nsfw_text'] })).toBe(true)
  })

  it('lets posts with links or promotion through', () => {
    expect(isHardReject({ verdict: 'rejected', reasons: ['spam'] })).toBe(false)
    expect(isHardReject({ verdict: 'rejected', reasons: ['external_link', 'promotional'] })).toBe(false)
    expect(isHardReject({ verdict: 'rejected', reasons: [] })).toBe(false)
    expect(isHardReject({ verdict: 'rejected' })).toBe(false)
  })

  it('never blocks approved text or outages', () => {
    expect(isHardReject({ verdict: 'approved', reasons: ['sexual'] })).toBe(false)
    expect(isHardReject({ verdict: 'rejected', reasons: ['moderation_unavailable'] })).toBe(false)
    expect(isHardReject(null)).toBe(false)
  })
})
