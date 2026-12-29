import { beforeEach, describe, expect, it, vi } from 'vitest'

const maybeSingle = vi.fn()
const createInitialProfile = vi.fn()
const update = vi.fn()

vi.mock('~/lib/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: () => maybeSingle() }) }),
      update: (patch: unknown) => {
        update(patch)
        const done = Promise.resolve({ error: null })
        return { eq: () => Object.assign(done, { is: () => done, eq: () => done }) }
      },
    }),
    rpc: async () => ({ data: null, error: null }),
  },
}))
vi.mock('~/lib/profile/profile.service', () => ({
  createInitialProfile: (user: unknown) => createInitialProfile(user),
}))
vi.mock('~/lib/profile/refresh', () => ({ refreshProfiles: vi.fn() }))

import type { User } from '@supabase/supabase-js'
import { enrichProfileFromAuth } from '~/features/auth/services/profile-enrichment'

const user = { id: 'user-1', email: 'a@b.co', user_metadata: {} } as unknown as User
const row = {
  id: 'user-1',
  full_name: 'Asha',
  email: 'a@b.co',
  phone: null,
  avatar_url: 'https://cdn.example/a.jpg',
  timezone: 'Asia/Kolkata',
  country_code: 'IN',
  preferred_language: 'en',
  location: 'India',
}

describe('enrichProfileFromAuth', () => {
  beforeEach(() => {
    maybeSingle.mockReset()
    createInitialProfile.mockReset()
    update.mockReset()
  })

  it('never creates a profile when the read fails', async () => {
    maybeSingle.mockResolvedValue({ data: null, error: { message: 'timeout' } })
    const result = await enrichProfileFromAuth(user)
    expect(result.error).toBe('timeout')
    expect(createInitialProfile).not.toHaveBeenCalled()
    expect(update).not.toHaveBeenCalled()
  })

  it('creates a profile only when the row is really missing', async () => {
    maybeSingle
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValue({ data: row, error: null })
    createInitialProfile.mockResolvedValue({ data: row, error: null })
    const result = await enrichProfileFromAuth(user)
    expect(createInitialProfile).toHaveBeenCalledTimes(1)
    expect(result.profile?.avatar_url).toBe(row.avatar_url)
  })

  it('keeps an existing photo', async () => {
    maybeSingle.mockResolvedValue({ data: row, error: null })
    await enrichProfileFromAuth({
      ...user,
      user_metadata: { avatar_url: 'https://lh3.googleusercontent.com/x' },
    } as User)
    expect(update).not.toHaveBeenCalled()
  })
})
