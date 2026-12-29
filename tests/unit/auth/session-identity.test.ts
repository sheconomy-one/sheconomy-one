import { describe, expect, it } from 'vitest'
import type { Session, User } from '@supabase/supabase-js'

import { stabilizeAuthSession } from '~/lib/auth/session-identity'

function user(over: Partial<User> = {}): User {
  return {
    id: 'user-1',
    app_metadata: {},
    user_metadata: {},
    aud: 'authenticated',
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    email: 'member@sheconomy.in',
    phone: '',
    ...over,
  } as User
}

function session(over: Partial<Session> = {}, userOver: Partial<User> = {}): Session {
  return {
    access_token: 'token-a',
    refresh_token: 'refresh-a',
    expires_in: 3600,
    token_type: 'bearer',
    user: user(userOver),
    ...over,
  } as Session
}

describe('stabilizeAuthSession', () => {
  it('returns the previous object when SIGNED_IN recovery repeats the same token', () => {
    const previous = session()
    const next = session()
    expect(stabilizeAuthSession(previous, next)).toBe(previous)
  })

  it('keeps the previous user object when only the access token rotates', () => {
    const previous = session()
    const next = session({ access_token: 'token-b' })
    const stabilized = stabilizeAuthSession(previous, next)
    expect(stabilized).not.toBe(previous)
    expect(stabilized?.access_token).toBe('token-b')
    expect(stabilized?.user).toBe(previous.user)
  })

  it('replaces the session when the signed-in user changes', () => {
    const previous = session()
    const next = session({}, { id: 'user-2' })
    expect(stabilizeAuthSession(previous, next)).toBe(next)
  })

  it('clears the session on sign-out', () => {
    expect(stabilizeAuthSession(session(), null)).toBeNull()
  })

  it('keeps the previous session when recovery rewrites user.updated_at', () => {
    const previous = session()
    const next = session({}, { updated_at: '2026-12-29T00:00:00.000Z' })
    expect(stabilizeAuthSession(previous, next)).toBe(previous)
  })

  it('replaces the user object on USER_UPDATED', () => {
    const previous = session()
    const next = session({}, { updated_at: '2026-12-29T00:00:00.000Z' })
    expect(stabilizeAuthSession(previous, next, { replaceUser: true })).toBe(next)
  })
})
