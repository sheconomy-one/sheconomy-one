import { describe, expect, it } from 'vitest'

import { APPLIES_TO, DISCOUNT_TYPES } from '~/lib/discount/discount.constants'
import { buildDefaultBogoRuleFormValues, parseDiscountForm } from '~/lib/discount/discount.validation'

describe('parseDiscountForm', () => {
  it('accepts a percentage offer even when an empty BOGO draft is attached', () => {
    const result = parseDiscountForm({
      discount_name: 'QA-FORM-1229 discount',
      discount_code: 'QAFORM1229',
      discount_type: DISCOUNT_TYPES.PERCENTAGE,
      discount_value: '10',
      applies_to: APPLIES_TO.ORDER,
      bogo_rule: buildDefaultBogoRuleFormValues(),
    })

    expect(result.isValid).toBe(true)
    expect(result.data?.discount_value).toBe(10)
    expect(result.data?.bogo_rule).toBeUndefined()
  })

  it('still requires buy products when the offer type is BOGO', () => {
    const result = parseDiscountForm({
      discount_name: 'QA BOGO',
      discount_type: DISCOUNT_TYPES.BOGO,
      discount_value: 0,
      applies_to: APPLIES_TO.ORDER,
      bogo_rule: buildDefaultBogoRuleFormValues(),
    })

    expect(result.isValid).toBe(false)
    expect(result.errors.some((error) => error.includes("At least one 'Buy'"))).toBe(true)
  })
})
