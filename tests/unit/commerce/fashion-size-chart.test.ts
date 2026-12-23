import { describe, expect, it } from 'vitest'

import {
  isFashionCategory,
  isSizeVariationGroup,
  resolveFashionSizeChart,
  shouldShowSizeChart,
} from '~/commerce/lib/fashion-size-chart'

describe('fashion-size-chart', () => {
  it('treats Size (and blouse size) as apparel size axes', () => {
    expect(isSizeVariationGroup('Size')).toBe(true)
    expect(isSizeVariationGroup('Select Size')).toBe(true)
    expect(isSizeVariationGroup('Available Sizes')).toBe(true)
    expect(isSizeVariationGroup('Blouse Size')).toBe(true)
    expect(isSizeVariationGroup('Size / Stitching Option')).toBe(true)
    expect(isSizeVariationGroup('UK')).toBe(true)
  })

  it('ignores pack/canvas/weight size axes', () => {
    expect(isSizeVariationGroup('Pack Size')).toBe(false)
    expect(isSizeVariationGroup('Pack Size / Net Weight')).toBe(false)
    expect(isSizeVariationGroup('Canvas Size')).toBe(false)
    expect(isSizeVariationGroup('Color')).toBe(false)
  })

  it('shows a generic chart whenever a size group exists (even numeric category ids)', () => {
    expect(shouldShowSizeChart({ category: '641', hasSizeGroup: true })).toBe(true)
    expect(shouldShowSizeChart({ category: '', hasSizeGroup: true })).toBe(true)
    expect(shouldShowSizeChart({ category: 'Sarees', hasSizeGroup: true })).toBe(true)
    expect(shouldShowSizeChart({ category: 'Sarees', hasSizeGroup: false })).toBe(false)
  })

  it('skips the clothing chart when Size holds product dimensions', () => {
    const painting = { category: 'Spiritual & Religious Paintings', hasSizeGroup: true }
    expect(shouldShowSizeChart({ ...painting, sizeValues: ['18" x 18"'] })).toBe(false)
    expect(shouldShowSizeChart({ ...painting, sizeValues: ['12 x 16 in', '24x36'] })).toBe(false)
    expect(shouldShowSizeChart({ category: '641', hasSizeGroup: true, sizeValues: ['A4', 'A3'] })).toBe(false)
    expect(shouldShowSizeChart({ category: '641', hasSizeGroup: true, sizeValues: ['250 g', '500 ml'] })).toBe(false)
    expect(shouldShowSizeChart({ category: 'Sarees', hasSizeGroup: true, sizeValues: ['30 cm'] })).toBe(false)
  })

  it('decides by size values when the category is not a named fashion category', () => {
    const unknown = { category: '641', hasSizeGroup: true }
    expect(shouldShowSizeChart({ ...unknown, sizeValues: ['S', 'M', 'XL'] })).toBe(true)
    expect(shouldShowSizeChart({ ...unknown, sizeValues: ['Free Size'] })).toBe(true)
    expect(shouldShowSizeChart({ ...unknown, sizeValues: ['UK 6', 'UK 7'] })).toBe(true)
    expect(shouldShowSizeChart({ ...unknown, sizeValues: ['28', '30', '32'] })).toBe(true)
    expect(shouldShowSizeChart({ ...unknown, sizeValues: ['2-3 years'] })).toBe(true)
    expect(shouldShowSizeChart({ category: 'Wall Decor', hasSizeGroup: true, sizeValues: ['Standard'] })).toBe(false)
    expect(shouldShowSizeChart({ category: 'Kurtis', hasSizeGroup: true, sizeValues: ['Standard'] })).toBe(true)
  })

  it('still recognizes named fashion categories', () => {
    expect(isFashionCategory('Sarees')).toBe(true)
    expect(isFashionCategory('Suit Sets & Salwar Suits')).toBe(true)
    expect(isFashionCategory('641')).toBe(false)
  })

  it('falls back to a standard women tops chart when category is unknown', () => {
    const chart = resolveFashionSizeChart('641', ['S', 'M', 'L'])
    expect(chart.title).toBe('Size chart')
    expect(chart.rows.some((row) => row.size === 'S')).toBe(true)
    expect(chart.columns.map((c) => c.key)).toEqual(['bust', 'waist', 'hip'])
  })
})
