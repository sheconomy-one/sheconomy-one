import { describe, expect, it, vi } from 'vitest'

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }))

vi.mock('~/lib/supabase/client', () => ({
  supabase: { functions: { invoke } },
}))

vi.mock('~/lib/supabase/env', () => ({
  supabaseConfig: { url: 'https://example.supabase.co' },
}))

vi.mock('~/co-work/lib/meeting-media-reconnect', () => ({
  MEETING_MEDIA_CREDENTIAL_MAX_ATTEMPTS: 2,
  meetingMediaCredentialRetryDelayMs: () => 0,
}))

import { fetchMediasoupCredentials } from '~/co-work/lib/mediasoup/mediasoup-credentials'

describe('mediasoup credential timeout', () => {
  it('rejects when the token request never returns', async () => {
    const hangRejects: Array<(cause: Error) => void> = []
    invoke.mockImplementation(
      () =>
        new Promise((_, reject) => {
          hangRejects.push(reject)
        }),
    )
    const input = { meetingId: 'm1', roomName: 'room', displayName: 'Me', session: 's1' }
    await expect(fetchMediasoupCredentials(input, { attemptTimeoutMs: 20 })).rejects.toThrow(
      /Check your connection/,
    )
    for (const reject of hangRejects) reject(new Error('test cleanup'))
  })
})
