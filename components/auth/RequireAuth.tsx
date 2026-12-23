import type { ReactNode } from 'react'

import { AuthSignInFlow } from '~/components/auth/AuthSignInFlow'
import { PageCenter } from '~/components/layout/FullWidthLayout'
import { Spinner } from '~/components/ui/chrome'
import { useAuth } from '~/hooks/useAuth'

type RequireAuthProps = {
  children: ReactNode
  redirectTo?: string
}

export function RequireAuth({ children, redirectTo }: RequireAuthProps) {
  const { isAuthenticated, isLoading } = useAuth()

  // Guests must see the sign-in form on first paint — a spinner-only SSR shell
  // fails PageSpeed and the production "no blank loader" bar.
  if (!isAuthenticated) {
    return <AuthSignInFlow returnTo={redirectTo} />
  }

  if (isLoading) {
    return (
      <PageCenter>
        <Spinner size="large" />
      </PageCenter>
    )
  }

  return <>{children}</>
}