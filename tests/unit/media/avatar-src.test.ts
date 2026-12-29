import { describe, expect, it } from 'vitest'

import {
  avatarSrcCandidates,
  normalizeAvatarSrc,
  normalizeStoredAvatarSrc,
} from '~/lib/media/avatar-src'

const CDN = 'https://dfasp73o8frrg.cloudfront.net/profile-avatars/u1/avatar-1.webp'

describe('avatar sources', () => {
  it('falls back to the CloudFront original after the resized photo', () => {
    const candidates = avatarSrcCandidates(
      'https://zsaqrrzwygzwrlzgymxk.supabase.co/storage/v1/object/public/profile-avatars/u1/avatar-1.webp?t=1',
      28,
    )
    expect(candidates).toHaveLength(2)
    expect(candidates[0]).toContain(encodeURIComponent(CDN))
    expect(candidates[1]).toBe(CDN)
  })

  it('loads external photos directly', () => {
    const google = 'https://lh3.googleusercontent.com/a/abc=s96-c'
    expect(avatarSrcCandidates(google, 40)).toEqual([google])
  })

  it('ignores empty values and stored device paths', () => {
    expect(avatarSrcCandidates('  ', 40)).toEqual([])
    expect(normalizeAvatarSrc('file:///tmp/a.jpg')).toBe('file:///tmp/a.jpg')
    expect(normalizeStoredAvatarSrc('file:///tmp/a.jpg')).toBeUndefined()
    expect(normalizeStoredAvatarSrc(CDN)).toBe(CDN)
  })
})
