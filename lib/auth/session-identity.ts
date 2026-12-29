import type { Session, User } from '@supabase/supabase-js'

/**
 * Keep React auth context identity stable across no-op SIGNED_IN recoveries.
 *
 * GoTrue re-emits SIGNED_IN with a brand-new session object whenever a web tab
 * becomes visible again, and native can emit TOKEN_REFRESHED with a new user
 * object even when the member did not change. Blindly storing those objects
 * makes every `user`-keyed effect refetch and looks like the whole app reloaded.
 */
export function stabilizeAuthSession(
  previous: Session | null,
  next: Session | null,
  options?: { replaceUser?: boolean },
): Session | null {
  if (!next) return null
  if (!previous) return next

  const previousUser = previous.user
  const nextUser = next.user
  if (!previousUser?.id || previousUser.id !== nextUser?.id) return next

  const sameToken = previous.access_token === next.access_token
  if (sameToken && !options?.replaceUser) return previous

  if (!options?.replaceUser) {
    return { ...next, user: previousUser }
  }

  return next
}
