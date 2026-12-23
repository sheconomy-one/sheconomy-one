import { validateNationalPhone } from '~/lib/phone/phone'
import type { Country } from '~/lib/phone/countries'

export function validateMobileNumber(national: string, country: Country): string | null {
  if (!national.trim()) return 'Enter your mobile number.'
  const result = validateNationalPhone(national, country)
  return result.ok ? null : result.error
}
