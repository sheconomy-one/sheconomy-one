import { useLocalSearchParams } from 'one'

import { AuthSignInFlow } from '~/components/auth/AuthSignInFlow'
import { SpaRedirect } from '~/components/navigation/SpaRedirect'
import { useAuth } from '~/hooks/useAuth'
import { useAccess } from '~/hooks/useAccess'
import {
  AUTH_RETURN_TO_PARAM,
  getReturnToFromLocation,
  normalizeReturnPath,
} from '~/lib/auth/redirect'

function useSignInReturnTo(): string {
  const params = useLocalSearchParams<Record<string, string | string[] | undefined>>()
  const raw = params[AUTH_RETURN_TO_PARAM]
  const fromParams = Array.isArray(raw) ? raw[0] : raw
  if (fromParams) return normalizeReturnPath(fromParams)
  return normalizeReturnPath(String(getReturnToFromLocation()))
}

export default function SignInScreen() {
  const { isAuthenticated } = useAuth()
  const { sanitizeReturnPath } = useAccess()
  const returnTo = useSignInReturnTo()

  // Paint the OTP form on the first HTML response. Waiting for session restore
  // left `/auth/sign-in` as an empty shell for crawlers and first paint.
  if (isAuthenticated) {
    return <SpaRedirect href={sanitizeReturnPath(returnTo) as import('one').Href} />
  }

  return <AuthSignInFlow returnTo={returnTo} />
}
