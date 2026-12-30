import type { Tables } from '~/lib/supabase'

/**
 * The signed-in member's `profiles` row as the app consumes it.
 *
 * Lives here (not in `hooks/useProfile`) so the cache and the store can share
 * the type without importing React.
 */
export type SessionProfile = Pick<
  Tables<'profiles'>,
  | 'id'
  | 'role'
  | 'full_name'
  | 'username'
  | 'email'
  | 'avatar_url'
  | 'cover_url'
  | 'headline'
  | 'bio'
  | 'is_verified'
  | 'blue_verified'
  | 'follower_count'
  | 'following_count'
  | 'connections_count'
  | 'location'
  | 'industry'
  | 'occupation'
  | 'website_url'
  | 'portfolio_url'
  | 'interests'
  | 'member_intents'
  | 'profile_completion_percentage'
  | 'gender'
  | 'phone'
  | 'phone_verified'
  | 'checkout_phone'
  | 'checkout_phone_verified_at'
>

/** Columns fetched for the session profile — keep in sync with `SessionProfile`. */
export const SESSION_PROFILE_COLUMNS =
  'id, role, full_name, username, email, phone, phone_verified, checkout_phone, checkout_phone_verified_at, avatar_url, cover_url, headline, bio, is_verified, blue_verified, follower_count, following_count, connections_count, location, industry, occupation, website_url, portfolio_url, interests, member_intents, profile_completion_percentage, gender, date_of_birth, marriage_anniversary'

const SESSION_PROFILE_KEYS = SESSION_PROFILE_COLUMNS.split(', ') as Array<keyof SessionProfile>

/** Copy only the fields `useProfile()` actually reads from a saved profiles row. */
export function sessionProfilePatchFromRow(
  row: Partial<SessionProfile> | Record<string, unknown> | null | undefined,
): Partial<SessionProfile> {
  if (!row) return {}
  const patch: Partial<SessionProfile> = {}
  for (const key of SESSION_PROFILE_KEYS) {
    if (key in row) {
      ;(patch as Record<string, unknown>)[key] = (row as Record<string, unknown>)[key]
    }
  }
  return patch
}
