import type { User } from '@supabase/supabase-js'
import { Platform } from 'react-native'

import { importSocialProfileHints } from '~/features/auth/services/social-profile-hints'
import { getCountryName, getDefaultCountryCode } from '~/lib/geo/country-code'
import { createInitialProfile } from '~/lib/profile/profile.service'
import { refreshProfiles } from '~/lib/profile/refresh'
import { supabase } from '~/lib/supabase/client'

export type OnboardingProfile = {
  id: string
  full_name: string | null
  email: string | null
  phone: string | null
  avatar_url: string | null
  phone_verified: boolean | null
  email_verified: boolean | null
  preferred_language: string | null
  interests: string[] | null
  timezone: string | null
  country_code: string | null
  member_intents: string[] | null
  onboarding_completed_at: string | null
  profile_completion_percentage: number | null
  location: string | null
  date_of_birth: string | null
}

export function detectDeviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

export async function detectPreferredLanguage(): Promise<string> {
  try {
    if (Platform.OS !== 'web') {
      const Localization = await import('expo-localization')
      const code = Localization.getLocales()?.[0]?.languageCode
      if (code) return code.toLowerCase().slice(0, 8)
    }
  } catch {
    // fall through
  }
  if (typeof navigator !== 'undefined' && navigator.language) {
    return navigator.language.split('-')[0]?.toLowerCase() || 'en'
  }
  return 'en'
}

export function detectCountryCode(): string {
  return getDefaultCountryCode()
}

const PROFILE_SELECT =
  'id, full_name, email, phone, avatar_url, phone_verified, email_verified, preferred_language, interests, timezone, country_code, member_intents, onboarding_completed_at, profile_completion_percentage, location, date_of_birth'

type OnboardingRead = { profile: OnboardingProfile | null; error: string | null }

async function readOnboardingProfile(userId: string): Promise<OnboardingRead> {
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select(PROFILE_SELECT)
      .eq('id', userId)
      .maybeSingle()
    if (error) return { profile: null, error: error.message || 'Could not load profile' }
    return { profile: (data as unknown as OnboardingProfile | null) ?? null, error: null }
  } catch (error) {
    return {
      profile: null,
      error: error instanceof Error ? error.message : 'Could not load profile',
    }
  }
}

export async function fetchOnboardingProfile(
  userId: string,
): Promise<OnboardingProfile | null> {
  return (await readOnboardingProfile(userId)).profile
}

/** Only remote URLs survive as a stored profile photo. */
function hasStoredAvatar(url: string | null | undefined): boolean {
  return /^https?:\/\//i.test(url?.trim() ?? '')
}

type EnrichResult = {
  profile: OnboardingProfile | null
  error: string | null
}

const inflight = new Map<string, Promise<EnrichResult>>()

/**
 * Sparse-fill profile fields from auth metadata + device locale.
 * Never overwrites non-empty profile values.
 */
export async function enrichProfileFromAuth(user?: User | null): Promise<EnrichResult> {
  const {
    data: { user: sessionUser },
  } = user ? { data: { user } } : await supabase.auth.getUser()

  const authUser = user ?? sessionUser
  if (!authUser) return { profile: null, error: 'Not signed in' }

  const running = inflight.get(authUser.id)
  if (running) return running
  const next = runEnrichment(authUser).finally(() => inflight.delete(authUser.id))
  inflight.set(authUser.id, next)
  return next
}

async function runEnrichment(authUser: User): Promise<EnrichResult> {
  let read = await readOnboardingProfile(authUser.id)
  if (read.error) read = await readOnboardingProfile(authUser.id)
  // A failed read says nothing about whether the row exists.
  if (read.error) return { profile: null, error: read.error }

  let profile = read.profile
  if (!profile) {
    const created = await createInitialProfile(authUser)
    if (created.error) return { profile: null, error: created.error }
    profile = await fetchOnboardingProfile(authUser.id)
  }
  if (!profile) return { profile: null, error: 'Profile not found' }

  const hints = importSocialProfileHints(authUser)
  const language = await detectPreferredLanguage()
  const timezone = detectDeviceTimezone()
  const country = detectCountryCode()

  const patch: Record<string, unknown> = {}

  if (!profile.full_name?.trim() && hints.fullName) patch.full_name = hints.fullName
  if (!profile.email?.trim() && (hints.email || authUser.email)) {
    patch.email = hints.email || authUser.email
  }
  if (!profile.phone?.trim() && authUser.phone) patch.phone = authUser.phone
  let avatarFilled = false
  if (!hasStoredAvatar(profile.avatar_url) && hasStoredAvatar(hints.avatarUrl)) {
    // Only fill while the stored value is still the one we read, so a photo
    // uploaded in the meantime is kept.
    const fill = supabase
      .from('profiles')
      .update({ avatar_url: hints.avatarUrl } as never)
      .eq('id', authUser.id)
    const { error } = await (profile.avatar_url == null
      ? fill.is('avatar_url', null)
      : fill.eq('avatar_url', profile.avatar_url))
    avatarFilled = !error
  }
  if (!profile.timezone?.trim()) patch.timezone = timezone
  if (!profile.country_code?.trim()) patch.country_code = country
  if (!profile.preferred_language?.trim()) patch.preferred_language = language
  if (!profile.location?.trim()) {
    const countryName = getCountryName(country)
    if (countryName) patch.location = countryName
  }

  if (Object.keys(patch).length > 0) {
    const { error } = await supabase
      .from('profiles')
      .update(patch as never)
      .eq('id', authUser.id)
    if (error) return { profile, error: error.message }
  }
  if (avatarFilled || Object.keys(patch).length > 0) refreshProfiles()

  // Refresh completion percentage from RPC when available.
  try {
    await supabase.rpc('calculate_profile_completion', { profile_id: authUser.id })
  } catch {
    // ignore
  }

  const next = await fetchOnboardingProfile(authUser.id)
  return { profile: next ?? profile, error: null }
}
