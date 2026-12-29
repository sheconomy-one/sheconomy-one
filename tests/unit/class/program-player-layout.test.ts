import { describe, expect, it } from 'vitest'

import {
  classProgramPlayerMaxHeight,
  classProgramPlayerMaxWidth,
  usesClassTwoColumnLayout,
} from '~/class/lib/program-player-layout'

describe('class program player layout', () => {
  it('keeps a 16:9 player on phones', () => {
    expect(classProgramPlayerMaxHeight(430, 932)).toBeNull()
  })

  it('caps the iPad player so the program title stays on screen', () => {
    const landscape = classProgramPlayerMaxHeight(1366, 1024)
    expect(landscape).toBeGreaterThanOrEqual(240)
    expect(landscape).toBeLessThanOrEqual(480)
    expect(landscape).toBeLessThan(1024 * 0.6)

    const portrait = classProgramPlayerMaxHeight(1024, 1366)
    expect(portrait).toBe(480)
  })

  it('keeps a capped player at 16:9', () => {
    expect(classProgramPlayerMaxWidth(450)).toBe(800)
  })

  it('uses the two-column watch layout on large native tablets', () => {
    expect(usesClassTwoColumnLayout(false, true, 1366)).toBe(true)
    expect(usesClassTwoColumnLayout(false, true, 1024)).toBe(false)
    expect(usesClassTwoColumnLayout(false, false, 1366)).toBe(false)
    expect(usesClassTwoColumnLayout(true, false, 1366)).toBe(true)
  })
})
