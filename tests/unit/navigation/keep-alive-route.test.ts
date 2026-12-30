import { describe, expect, it } from 'vitest'

import { keepAlivePanePath, keepAlivePath } from '~/lib/navigation/keep-alive-route'

describe('keepAlivePath', () => {
  it('keeps product-root tabs and ignores nested screens', () => {
    expect(keepAlivePath('/')).toBe('/')
    expect(keepAlivePath('')).toBe('/')
    expect(keepAlivePath('/community')).toBe('/community')
    expect(keepAlivePath('/community/')).toBe('/community')
    expect(keepAlivePath('/chat')).toBe('/chat')
    expect(keepAlivePath('/class')).toBe('/class')
    expect(keepAlivePath('/class/video')).toBe('/class')
    expect(keepAlivePath('/class/audio')).toBe('/class')
    expect(keepAlivePath('/class/playlists')).toBeNull()
    expect(keepAlivePath('/class/intro-sewing')).toBeNull()
    expect(keepAlivePath('/co-work')).toBe('/co-work')
    expect(keepAlivePath('/community/network')).toBeNull()
    expect(keepAlivePath('/listing')).toBe('/')
    expect(keepAlivePath('/listing/silk-saree')).toBeNull()
    expect(keepAlivePath('/profile')).toBeNull()
  })

  it('reports the live Class catalog path for the mounted pane', () => {
    expect(keepAlivePanePath('/class', '/class/audio')).toBe('/class/audio')
    expect(keepAlivePanePath('/class', '/community')).toBe('/class')
    expect(keepAlivePanePath('/', '/community')).toBe('/')
  })
})
