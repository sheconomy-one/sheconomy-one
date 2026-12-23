import { supabase } from '~/lib/supabase/client'
import { requestGoTrueOtp, withAuthTimeout } from '~/lib/supabase/gotrue-otp'
import { DEFAULT_COUNTRY, type Country } from '~/lib/phone/countries'
import {
  canonicalE164Phone,
  formatPhoneForDisplay as formatPhoneDisplay,
  isValidPhone as isValidNationalPhone,
  normalizePhoneNumber as normalizeE164,
  toE164Phone,
  validateNationalPhone,
} from '~/lib/phone/phone'

export type PhoneAuthInput = {
  country: Country
  nationalNumber: string
}

export { validateNationalPhone, toE164Phone, formatPhoneDisplay as formatPhoneForDisplay }

export function normalizePhoneNumber(value: string, country: Country = DEFAULT_COUNTRY) {
  return normalizeE164(value, country)
}

export function isValidPhone(nationalNumber: string, country: Country = DEFAULT_COUNTRY) {
  return isValidNationalPhone(nationalNumber, country)
}

export function buildPhoneIdentifier(input: PhoneAuthInput) {
  return validateNationalPhone(input.nationalNumber, input.country)
}

/** Sends SMS OTP. Pass E.164 phone or country + national number. */
export async function sendPhoneOtp(
  phone: string | PhoneAuthInput,
  metadata?: { fullName?: string },
) {
  const normalized =
    typeof phone === 'string'
      ? normalizeE164(phone)
      : (() => {
          const result = validateNationalPhone(phone.nationalNumber, phone.country)
          return result.ok ? result.e164 : ''
        })()

  if (!normalized) {
    return {
      data: { user: null, session: null },
      error: { message: 'Invalid phone number.', name: 'AuthApiError', status: 400 } as never,
    }
  }

  return requestGoTrueOtp({
    phone: normalized,
    create_user: true,
    data: metadata?.fullName ? { full_name: metadata.fullName.trim() } : undefined,
    channel: 'sms',
  })
}

export async function verifyPhoneOtp(phone: string | PhoneAuthInput, token: string) {
  const normalized =
    typeof phone === 'string'
      ? normalizeE164(phone)
      : (() => {
          const result = validateNationalPhone(phone.nationalNumber, phone.country)
          return result.ok ? result.e164 : ''
        })()

  return withAuthTimeout(
    supabase.auth.verifyOtp({
      phone: normalized,
      token: token.trim(),
      type: 'sms',
    }),
    'Verifying the code is taking too long. Please try again.',
  )
}

function resolveE164Phone(phone: string | PhoneAuthInput): string {
  if (typeof phone === 'string') return canonicalE164Phone(phone)
  const result = validateNationalPhone(phone.nationalNumber, phone.country)
  return result.ok ? result.e164 : ''
}

/**
 * Link or change phone on the **current** session (checkout / profile).
 * Uses `updateUser` + `phone_change` OTP — does not call `signInWithOtp`.
 */
export async function sendAuthenticatedPhoneChangeOtp(phone: string | PhoneAuthInput) {
  const normalized = resolveE164Phone(phone)
  if (!normalized) {
    return {
      data: { user: null },
      error: { message: 'Invalid phone number.', name: 'AuthApiError', status: 400 } as never,
    }
  }
  return supabase.auth.updateUser({ phone: normalized })
}

/** Verify phone OTP for the logged-in user without replacing the session. */
export async function verifyAuthenticatedPhoneChange(phone: string | PhoneAuthInput, token: string) {
  const normalized = resolveE164Phone(phone)
  if (!normalized) {
    return {
      data: { user: null, session: null },
      error: { message: 'Invalid phone number.', name: 'AuthApiError', status: 400 } as never,
    }
  }

  let result = await supabase.auth.verifyOtp({
    phone: normalized,
    token: token.trim(),
    type: 'phone_change',
  })

  if (result.error) {
    result = await supabase.auth.verifyOtp({
      phone: normalized,
      token: token.trim(),
      type: 'sms',
    })
  }

  return result
}
