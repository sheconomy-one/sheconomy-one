import type { ReactNode } from 'react'
import { Platform } from 'react-native'

import { AuthSignInFlow } from '~/components/auth/AuthSignInFlow'
import { SoftLoadFallback } from '~/components/brand/SoftLoadFallback'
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
    if (isLoading && Platform.OS !== 'web') return <SoftLoadFallback />
    if (Platform.OS === 'web') {
      const fill = { flex: 1, minHeight: '100%', width: '100%' } as const
      return (
        <>
          <div data-she-pending-guest={isLoading ? '' : undefined} style={{ display: 'flex', ...fill }}>
            <AuthSignInFlow returnTo={redirectTo} />
          </div>
          {isLoading ? (
            <div data-she-pending-skeleton="" style={fill}>
              <SoftLoadFallback />
            </div>
          ) : null}
        </>
      )
    }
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
