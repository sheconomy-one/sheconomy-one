import { DEFAULT_COUNTRY } from '~/lib/phone/countries'
import { parseE164Phone, validateNationalPhone } from '~/lib/phone/phone'

import {
  isShopReadyForSubmission,
  validateShopData as validateShopDataBase,
  validateShopField as validateShopFieldBase,
  validateShopStep as validateShopStepBase,
} from '~/lib/shop/shop.validation'
import type { ShopFormData, ShopValidationResult } from '~/lib/shop/shop.type'
import type { Validator } from '~/lib/validation'

export { isShopReadyForSubmission }

/** Country-aware phone validation — matches auth sign-in rules (E.164 in storage). */
export function validateShopPhoneNumber(value: string): string | null {
  const trimmed = value.trim()
  if (!trimmed) return null

  if (trimmed.startsWith('+')) {
    const parsed = parseE164Phone(trimmed)
    if (!parsed) {
      return 'Please enter a valid phone number with country code.'
    }
    const result = validateNationalPhone(parsed.nationalNumber, parsed.country)
    return result.ok ? null : result.error
  }

  const result = validateNationalPhone(trimmed, DEFAULT_COUNTRY)
  return result.ok ? null : result.error
}

export function validateShopField(
  field: keyof ShopFormData,
  value: unknown,
): { isValid: boolean; error: string | null } {
  if (field === 'shop_phone_number') {
    const error = validateShopPhoneNumber(value == null ? '' : String(value))
    return { isValid: !error, error }
  }
  return validateShopFieldBase(field, value)
}

export const shopPhoneValidator: Validator = (value: string) => validateShopPhoneNumber(value)

export function validateShopData(data: Partial<ShopFormData>): ShopValidationResult {
  const result = validateShopDataBase(data)
  const phoneError = validateShopPhoneNumber(data.shop_phone_number ?? '')
  if (!phoneError) return result
  return {
    isValid: false,
    errors: { ...result.errors, shop_phone_number: phoneError },
  }
}

export function validateShopStep(
  stepId: Parameters<typeof validateShopStepBase>[0],
  data: Partial<ShopFormData>,
) {
  const result = validateShopStepBase(stepId, data)
  if (stepId !== 'contact' || !data.shop_phone_number?.trim()) return result
  const phoneError = validateShopPhoneNumber(data.shop_phone_number)
  if (!phoneError) return result
  const errors = { ...result.errors, shop_phone_number: phoneError }
  return { isValid: false, errors, isComplete: false }
}
