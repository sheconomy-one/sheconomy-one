import { describe, expect, it } from 'vitest'

import {
  feedCarouselFrameHeight,
  feedImageFrameHeight,
  feedImageNeedsCover,
  feedVideoFrameHeight,
} from '~/lib/media/responsive-frame'

describe('responsive media frames', () => {
  it('keeps feed videos on a 16:9 box that shrinks with the card', () => {
    expect(feedVideoFrameHeight(390)).toBe(Math.round(390 * (9 / 16)))
    expect(feedVideoFrameHeight(1200)).toBe(480)
  })

  it('sizes photos from natural aspect and clamps extreme portraits', () => {
    expect(feedImageFrameHeight(400, 16 / 9)).toBe(Math.round(400 / (16 / 9)))
    expect(feedImageFrameHeight(400, 0.4)).toBe(Math.min(560, Math.round(400 * 1.35)))
    expect(feedImageNeedsCover(400, 0.4)).toBe(true)
    expect(feedImageNeedsCover(400, 16 / 9)).toBe(false)
  })

  it('gives carousels a stable height from the measured width', () => {
    expect(feedCarouselFrameHeight(360, false)).toBe(feedImageFrameHeight(360, 4 / 5))
    expect(feedCarouselFrameHeight(360, true)).toBe(feedVideoFrameHeight(360))
    expect(feedCarouselFrameHeight(360, false, 400)).toBe(feedImageFrameHeight(360, 4 / 5, 340))
  })
})
