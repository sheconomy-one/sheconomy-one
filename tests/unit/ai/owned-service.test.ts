import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

let token = 'a'

vi.mock('~/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: token } } }) } },
}))
vi.mock('~/lib/ai/language', () => ({ withAiLanguage: (body: unknown) => body }))

import { hedgeRequest, idsFromOwnedRank, invokeOwnedAssist } from '~/lib/ai/owned-service'

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status })
}

describe('owned SHErpa host', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    token = `${token}x`
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('skips the host after a server failure', async () => {
    fetchMock.mockResolvedValue(json({}, 500))
    await expect(invokeOwnedAssist({ action: 'suggestions' })).rejects.toThrow()
    await expect(invokeOwnedAssist({ action: 'moderate_text' })).resolves.toBeNull()
    await expect(idsFromOwnedRank({ kind: 'for_you' })).resolves.toBeNull()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('retries text transforms without a session', async () => {
    fetchMock.mockImplementation(async (_url: string, init: RequestInit) =>
      (init.headers as Record<string, string>).Authorization ? json({}, 500) : json({ issues: [] }),
    )
    await expect(invokeOwnedAssist({ action: 'writing_check', message: 'hi' })).resolves.toEqual({
      issues: [],
    })
    await expect(invokeOwnedAssist({ action: 'translate', message: 'hi' })).resolves.toEqual({
      issues: [],
    })
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('keeps using a healthy host', async () => {
    fetchMock.mockImplementation(async () => json({ ok: true }))
    await invokeOwnedAssist({ action: 'suggestions' })
    await invokeOwnedAssist({ action: 'suggestions' })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})

describe('hedgeRequest', () => {
  afterEach(() => vi.useRealTimers())

  it('uses the fallback when the primary stalls', async () => {
    vi.useFakeTimers()
    const result = hedgeRequest(new Promise<string>(() => {}), async () => 'edge', 100)
    await vi.advanceTimersByTimeAsync(100)
    await expect(result).resolves.toBe('edge')
  })

  it('reports the primary error when both fail', async () => {
    await expect(
      hedgeRequest(Promise.reject(new Error('owned')), async () => {
        throw new Error('edge')
      }, 100),
    ).rejects.toThrow('owned')
  })
})
