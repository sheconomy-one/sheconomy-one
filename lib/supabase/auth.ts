import { supabase } from '~/lib/supabase/client'
import { isValidEmail } from '~/lib/supabase/auth-session'
import { requestGoTrueOtp, withAuthTimeout } from '~/lib/supabase/gotrue-otp'
import type { PhoneAuthInput } from '~/lib/supabase/auth-phone'

/**
 * Passwordless auth only — no separate sign-up flow.
 * `signInWithOtp` uses `shouldCreateUser: true` so Supabase auto-registers
 * new users on first successful OTP verification.
 *
 * Phone OTP lives in `~/lib/supabase/auth-phone` so email sign-in does not
 * download the country/phone catalog on first paint.
 */

export type OtpChannel = 'email' | 'phone'

export type { PhoneAuthInput }
export type { SignOutScope } from '~/lib/supabase/auth-session'
export { getSession, isValidEmail, signOut } from '~/lib/supabase/auth-session'

/** Sends email OTP. Creates a new Supabase user on first successful verification. */
export async function sendEmailOtp(email: string, metadata?: { fullName?: string }) {
  return requestGoTrueOtp({
    email: email.trim().toLowerCase(),
    create_user: true,
    data: metadata?.fullName ? { full_name: metadata.fullName.trim() } : undefined,
  })
}

export async function verifyEmailOtp(email: string, token: string) {
  return withAuthTimeout(
    supabase.auth.verifyOtp({
      email: email.trim().toLowerCase(),
      token: token.trim(),
      type: 'email',
    }),
    'Verifying the code is taking too long. Please try again.',
  )
}

export async function sendOtp(
  channel: OtpChannel,
  identifier: string | PhoneAuthInput,
  metadata?: { fullName?: string },
) {
  if (channel === 'email') {
    return sendEmailOtp(identifier as string, metadata)
  }
  const { sendPhoneOtp } = await import('~/lib/supabase/auth-phone')
  return sendPhoneOtp(identifier as string | PhoneAuthInput, metadata)
}

export async function verifyOtp(
  channel: OtpChannel,
  identifier: string | PhoneAuthInput,
  token: string,
) {
  if (channel === 'email') {
    return verifyEmailOtp(identifier as string, token)
  }
  const { verifyPhoneOtp } = await import('~/lib/supabase/auth-phone')
  return verifyPhoneOtp(identifier as string | PhoneAuthInput, token)
}

/** Send email-change OTP to the current session (does not sign the user out). */
export async function sendAuthenticatedEmailChangeOtp(email: string) {
  const normalized = email.trim().toLowerCase()
  if (!isValidEmail(normalized)) {
    return {
      data: { user: null },
      error: { message: 'Invalid email address.', name: 'AuthApiError', status: 400 } as never,
    }
  }
  return supabase.auth.updateUser({ email: normalized })
}

/** Verify email OTP for the logged-in user without replacing the session. */
export async function verifyAuthenticatedEmailChange(email: string, token: string) {
  const normalized = email.trim().toLowerCase()
  return supabase.auth.verifyOtp({
    email: normalized,
    token: token.trim(),
    type: 'email_change',
  })
}
