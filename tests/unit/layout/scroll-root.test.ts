import { describe, expect, it } from 'vitest'

import { parseRootMarginPx, resolveDomNode } from '~/lib/layout/scroll-root'

describe('scroll root helpers', () => {
  it('parses observer root margins', () => {
    expect(parseRootMarginPx('600px')).toBe(600)
    expect(parseRootMarginPx(480)).toBe(480)
    expect(parseRootMarginPx('nope')).toBe(480)
  })

  it('returns null for missing sentinel nodes', () => {
    expect(resolveDomNode(null)).toBeNull()
    expect(resolveDomNode(undefined)).toBeNull()
  })
})
