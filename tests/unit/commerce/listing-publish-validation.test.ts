import { describe, expect, it } from 'vitest'

import {
  normalizePrimary,
  stepForListingField,
  validatePublishStep,
} from '~/commerce/components/vendor/listing-publish/listing-publish.utils'
import { LISTING_PUBLISH_STEP_IDS } from '~/commerce/components/vendor/listing-publish/listing-publish.constants'
import { EMPTY_LISTING_FORM_DATA, LISTING_TYPES } from '~/lib/listing/listing.type'
import type { ListingFormData, ListingImageDraft } from '~/lib/listing/listing.type'

function form(overrides: Partial<ListingFormData> = {}): ListingFormData {
  return { ...EMPTY_LISTING_FORM_DATA, ...overrides }
}

describe('publish section validation', () => {
  it('lets the basics step pass before a price has been entered', () => {
    const result = validatePublishStep(
      LISTING_PUBLISH_STEP_IDS.BASIC,
      form({
        title: 'Handwoven cotton scarf',
        description:
          'Soft handwoven cotton scarf with natural dyes, ideal for everyday wear across seasons.',
        price: '250',
      }),
    )
    expect(result.isValid).toBe(true)
    expect(result.errors).toEqual({})
  })

  it('requires a description on the basics step', () => {
    const result = validatePublishStep(
      LISTING_PUBLISH_STEP_IDS.BASIC,
      form({ title: 'Handwoven cotton scarf', description: 'Too short', price: '' }),
    )
    expect(result.isValid).toBe(false)
    expect(result.errors.description).toBeTruthy()
  })

  it('blocks the basics step when the title is missing', () => {
    const result = validatePublishStep(LISTING_PUBLISH_STEP_IDS.BASIC, form({ title: '' }))
    expect(result.isValid).toBe(false)
    expect(result.errors.title).toBeTruthy()
  })

  it('requires a price on the pricing step', () => {
    expect(validatePublishStep(LISTING_PUBLISH_STEP_IDS.PRICING, form({ price: '' })).isValid).toBe(false)
    expect(validatePublishStep(LISTING_PUBLISH_STEP_IDS.PRICING, form({ price: '250' })).isValid).toBe(true)
  })

  it('skips the listing price when a named option has its own selling price', () => {
    const priced = form({
      price: '',
      variations: [{ variation_name: 'Color', variation_value: 'Red', price: 300, stock: 3 }],
    })
    expect(validatePublishStep(LISTING_PUBLISH_STEP_IDS.PRICING, priced).isValid).toBe(true)
    expect(validatePublishStep(LISTING_PUBLISH_STEP_IDS.DETAILS, priced).errors.variations).toBeUndefined()
  })

  it('requires a selling price on each named option', () => {
    const result = validatePublishStep(
      LISTING_PUBLISH_STEP_IDS.DETAILS,
      form({
        listing_type: LISTING_TYPES.PHYSICAL,
        materials: [{ material_name: 'Cotton' }],
        stock: '4',
        variations: [{ variation_name: 'Color', variation_value: 'Red', price: null }],
      }),
    )
    expect(result.errors.variations).toMatch(/selling price/i)
  })

  it('asks physical listings for a material, a variation, and stock', () => {
    const missing = validatePublishStep(
      LISTING_PUBLISH_STEP_IDS.DETAILS,
      form({ listing_type: LISTING_TYPES.PHYSICAL, stock: '' }),
    )
    expect(missing.errors.materials).toBeTruthy()
    expect(missing.errors.variations).toBeTruthy()
    expect(missing.errors.stock).toBeTruthy()
  })

  it('shows publish-blocking product info and package errors on the details step', () => {
    const base = {
      listing_type: LISTING_TYPES.PHYSICAL,
      materials: [{ material_name: 'Soy wax' }],
      variations: [{ variation_name: 'Color', variation_value: '' }],
      stock: '10',
    }
    const missing = validatePublishStep(LISTING_PUBLISH_STEP_IDS.DETAILS, form(base))
    expect(missing.errors.brand).toBeTruthy()
    expect(missing.errors.manufacturer_name).toBeTruthy()
    expect(missing.errors.country_of_origin).toBeTruthy()
    expect(missing.errors.key_features).toBeTruthy()
    expect(missing.errors.weight).toBeTruthy()
    expect(missing.errors.package_length_cm).toBeTruthy()

    const filled = validatePublishStep(
      LISTING_PUBLISH_STEP_IDS.DETAILS,
      form({
        ...base,
        weight: '200',
        listing_metadata: { package_length_cm: '10', package_width_cm: '10', package_height_cm: '12' },
        product_info: {
          brand: 'Saanjh',
          generic_name: 'Scented candle',
          manufacturer_name: 'Saanjh Craft Studio',
          manufacturer_address: 'Jaipur, Rajasthan',
          country_of_origin: 'India',
          key_features: ['Hand-poured soy wax', '', 'Lead-free cotton wick', 'Sandalwood and rose'],
        },
      }),
    )
    expect(filled.errors).toEqual({})
  })

  it('maps each error field to the step that shows it', () => {
    expect(stepForListingField('title')).toBe(LISTING_PUBLISH_STEP_IDS.BASIC)
    expect(stepForListingField('price')).toBe(LISTING_PUBLISH_STEP_IDS.PRICING)
    expect(stepForListingField('categories')).toBe(LISTING_PUBLISH_STEP_IDS.CATEGORIES)
    expect(stepForListingField('images')).toBe(LISTING_PUBLISH_STEP_IDS.IMAGES)
    expect(stepForListingField('meta_title')).toBe(LISTING_PUBLISH_STEP_IDS.SEO)
    expect(stepForListingField('brand')).toBe(LISTING_PUBLISH_STEP_IDS.DETAILS)
    expect(stepForListingField('package_width_cm')).toBe(LISTING_PUBLISH_STEP_IDS.DETAILS)
  })
})

describe('listing photo order', () => {
  it('adds a second photo when the first one is frozen in the store', () => {
    const stored = Object.freeze([
      Object.freeze({ image_url: 'blob:a', is_primary: true, display_order: 0 }),
    ]) as unknown as ListingImageDraft[]
    const next = normalizePrimary([...stored, { image_url: 'blob:b', is_primary: false, display_order: 1 }])
    expect(next.map((image) => image.image_url)).toEqual(['blob:a', 'blob:b'])
    expect(next.map((image) => image.is_primary)).toEqual([true, false])
  })

  it('promotes the next shared photo when the primary is removed', () => {
    const next = normalizePrimary([
      { image_url: 'blob:v', is_primary: false, display_order: 0, variant_temp_key: 'var-1' },
      { image_url: 'blob:b', is_primary: false, display_order: 1 },
    ])
    expect(next.map((image) => [image.display_order, image.is_primary])).toEqual([
      [0, false],
      [1, true],
    ])
  })
})
