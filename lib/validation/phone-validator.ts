import { isValidPhone } from '~/lib/phone/phone'

import type { Validator } from '~/lib/validation/validators'

/** E.164 / national phone — delegates to `lib/phone` country rules. */
export function phone(message = 'Enter a valid mobile number with country code.'): Validator {
  return (value: string) => {
    if (!value.trim()) return null
    return isValidPhone(value.trim()) ? null : message
  }
}
