import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('~/lib/ai/owned-service', () => ({ invokeOwnedAssist: vi.fn() }))

import { invokeOwnedAssist } from '~/lib/ai/owned-service'
import {
  BLOCKED_CONTENT_MESSAGE,
  blockedContentMessage,
  isHardReject,
  resetTextCheckBackoff,
  TEXT_CHECK_BUDGET_MS,
} from '~/lib/safety/content-screen'

describe('blockedContentMessage', () => {
  const invoke = vi.mocked(invokeOwnedAssist)

  beforeEach(() => {
    invoke.mockReset()
    resetTextCheckBackoff()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('blocks rejected text', async () => {
    invoke.mockResolvedValue({ verdict: 'rejected', reasons: ['sexual'] })
    await expect(blockedContentMessage('hello')).resolves.toBe(BLOCKED_CONTENT_MESSAGE)
  })

  it('skips emoji-only text', async () => {
    await expect(blockedContentMessage('😀 123!')).resolves.toBeNull()
    expect(invoke).not.toHaveBeenCalled()
  })

  it('stops waiting on a hung service and backs off', async () => {
    vi.useFakeTimers()
    invoke.mockReturnValue(new Promise(() => {}))
    const pending = blockedContentMessage('hello')
    await vi.advanceTimersByTimeAsync(TEXT_CHECK_BUDGET_MS)
    await expect(pending).resolves.toBeNull()
    await expect(blockedContentMessage('again')).resolves.toBeNull()
    expect(invoke).toHaveBeenCalledTimes(1)
  })
})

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
