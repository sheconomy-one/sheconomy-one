import type { Session, User } from '@supabase/supabase-js'

function sameUserSnapshot(previous: User, next: User): boolean {
  return (
    previous.id === next.id &&
    previous.updated_at === next.updated_at &&
    previous.email === next.email &&
    previous.phone === next.phone
  )
}

/**
 * Keep React auth context identity stable across no-op SIGNED_IN recoveries.
 *
 * GoTrue re-emits SIGNED_IN with a brand-new session object whenever the tab
 * becomes visible again — even when the access token did not change. Blindly
 * storing that object makes every `user`-keyed effect refetch and looks like
 * the whole app reloaded.
 */
export function stabilizeAuthSession(
  previous: Session | null,
  next: Session | null,
): Session | null {
  if (!next) return null
  if (!previous) return next

  const previousUser = previous.user
  const nextUser = next.user
  if (!previousUser?.id || previousUser.id !== nextUser?.id) return next

  const sameToken = previous.access_token === next.access_token
  const sameUser = sameUserSnapshot(previousUser, nextUser)
  if (sameToken && sameUser) return previous

  if (sameUser) {
    return { ...next, user: previousUser }
  }

  return next
}
