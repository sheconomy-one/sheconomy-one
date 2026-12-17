import { describe, expect, it } from 'vitest'

import {
  getListingSizeChartKind,
  parseSellerSizeChart,
} from '~/commerce/lib/listing-size-chart'
import {
  hasListingProductInfo,
  parseListingProductInfo,
} from '~/commerce/lib/listing-product-info'

describe('listing size charts', () => {
  it('identifies clothing and footwear from category or title', () => {
    expect(getListingSizeChartKind('Women clothing', null)).toBe('apparel')
    expect(getListingSizeChartKind(null, 'Leather running shoes')).toBe('footwear')
    expect(getListingSizeChartKind('Jewellery', 'Silver earrings')).toBeNull()
  })

  it('parses pipe-delimited seller charts and ignores markdown separators', () => {
    expect(
      parseSellerSizeChart('| Size | Chest (cm) | Waist (cm) |\n| --- | --- | --- |\n| S | 84 | 66 |'),
    ).toEqual({
      headers: ['Size', 'Chest (cm)', 'Waist (cm)'],
      rows: [['S', '84', '66']],
    })
  })

  it('reads seller chart text from listing metadata without treating it as product specifications', () => {
    const info = parseListingProductInfo(null, {
      size_chart: 'Size | Chest (cm)\nS | 84',
    })

    expect(info.sizeChart).toBe('Size | Chest (cm)\nS | 84')
    expect(hasListingProductInfo(info)).toBe(false)
  })
})
