import { lazy, Suspense, type ReactNode } from 'react'
import { Platform } from 'react-native'
import { usePathname } from 'one'

import { SpaRedirect } from '~/components/navigation/SpaRedirect'
import { ProfileUnavailable } from '~/components/auth/ProfileUnavailable'
import { YStack } from '~/components/ui/chrome'
import { SoftLoadFallback } from '~/components/brand/SoftLoadFallback'
import { canAccessPath as checkAccessPath, getGuestSignInReturnTo } from '~/lib/auth/access'
import { isChatPath, isCommunityPath } from '~/lib/routes'
import { useAccess } from '~/hooks/useAccess'
import { useAppLayout } from '~/hooks/useAppLayout'

const AuthSignInFlow = lazy(() =>
  import('~/components/auth/AuthSignInFlow').then((module) => ({
    default: module.AuthSignInFlow,
  })),
)

type AppAccessGateProps = {
  children: ReactNode
}

function GuestSignIn({ returnTo, pending }: { returnTo?: string | null; pending?: boolean }) {
  const body = (
    <Suspense fallback={<SoftLoadFallback />}>
      <AuthSignInFlow returnTo={returnTo ?? undefined} />
    </Suspense>
  )
  if (Platform.OS === 'web') {
    // The boot script in app/_layout marks browsers with a stored session, so
    // members see a skeleton instead of the SSR sign-in form while auth loads.
    const fill = { flex: 1, minHeight: '100%', width: '100%' } as const
    return (
      <>
        <div
          role="main"
          data-she-pending-guest={pending ? '' : undefined}
          style={{ display: 'flex', ...fill }}
        >
          {body}
        </div>
        {pending ? (
          <div data-she-pending-skeleton="" style={fill}>
            <SoftLoadFallback />
          </div>
        ) : null}
      </>
    )
  }
  return body
}

/**
 * `children` holds the root `<Slot />`. The router refuses to navigate while it
 * is unmounted, so keep it mounted under the guest sign-in overlay.
 * Otherwise the auth back button looks dead after a notification or deep link.
 */
function GuestSignInKeepingSlot({
  children,
  returnTo,
  pending,
}: {
  children: ReactNode
  returnTo?: string | null
  pending?: boolean
}) {
  return (
    <YStack flex={1} width="100%" minHeight="100%" position="relative">
      {/* Keep the navigator laid out. iOS drops later deep links when the Slot
          is display:none under the guest sign-in overlay. */}
      <YStack flex={1} width="100%" minHeight="100%">
        {children}
      </YStack>
      <YStack
        position="absolute"
        top={0}
        right={0}
        bottom={0}
        left={0}
        zIndex={1000}
        width="100%"
        height="100%"
      >
        <GuestSignIn returnTo={returnTo} pending={pending} />
      </YStack>
    </YStack>
  )
}

function Shell({ children, documentScroll }: { children: ReactNode; documentScroll: boolean }) {
  return (
    <YStack
      flex={documentScroll ? undefined : 1}
      flexGrow={documentScroll ? 1 : undefined}
      flexShrink={documentScroll ? 0 : undefined}
      width="100%"
      maxWidth="100%"
      alignSelf="stretch"
      minHeight={documentScroll ? undefined : 0}
      overflow={documentScroll ? 'visible' : 'hidden'}
      // Grow with page content on desktop web — avoid flex-basis 0 collapse.
      style={
        documentScroll
          ? ({ flex: '1 0 auto', minHeight: '100dvh' } as const)
          : undefined
      }
    >
      {children}
    </YStack>
  )
}

function Loading() {
  const body = <SoftLoadFallback />
  if (Platform.OS === 'web') {
    return (
      <div role="main" style={{ display: 'flex', flex: 1, minHeight: '100%', width: '100%' }}>
        {body}
      </div>
    )
  }
  return body
}

function pathNeedsAuthOrVerify(pathname: string): boolean {
  return (
    getGuestSignInReturnTo('guest', pathname) != null ||
    isCommunityPath(pathname) ||
    isChatPath(pathname) ||
    !checkAccessPath('male', pathname, false)
  )
}

/** Redirects users away from routes their access tier cannot use. */
export function AppAccessGate({ children }: AppAccessGateProps) {
  const pathname = usePathname()
  const {
    tier,
    isLoading,
    isAuthenticated,
    isProfileKnown,
    isProfileConfirmed,
    isProfileUnavailable,
    canAccessPath,
    getDeniedRedirect,
  } = useAccess()
  const { isDesktopWeb } = useAppLayout()
  const useDocumentScroll = Platform.OS === 'web' && isDesktopWeb

  const guestSignInReturnTo = getGuestSignInReturnTo(tier, pathname)
  const guestCanBrowsePath =
    checkAccessPath('guest', pathname) && getGuestSignInReturnTo('guest', pathname) === null
  const guestCanBrowseWhileAuthLoads = !isAuthenticated && guestCanBrowsePath

  if (isLoading) {
    // A cached profile can grant women-first tabs immediately. Unknown rows
    // still wait so male members never flash Community or Chat.
    if (isAuthenticated && pathNeedsAuthOrVerify(pathname)) {
      if (isProfileKnown && canAccessPath(pathname)) {
        return <Shell documentScroll={useDocumentScroll}>{children}</Shell>
      }
      return <Loading />
    }
    if (isAuthenticated || guestCanBrowseWhileAuthLoads || guestCanBrowsePath) {
      return <Shell documentScroll={useDocumentScroll}>{children}</Shell>
    }
    // Guests on community/chat must not wait on a blank loader — paint sign-in
    // on web, Android, and iOS while auth is still settling.
    if (!isAuthenticated && guestSignInReturnTo) {
      return (
        <GuestSignInKeepingSlot returnTo={guestSignInReturnTo} pending>
          {children}
        </GuestSignInKeepingSlot>
      )
    }
    return <Loading />
  }

  // The fetch timeout settles the store with an empty profile, which reads as the
  // limited tier. Redirecting on that sent verified members to ?gender=restricted
  // while their own row was still in flight, so wait for a real answer instead.
  if (isAuthenticated && !isProfileKnown) {
    if (pathNeedsAuthOrVerify(pathname)) {
      return isProfileUnavailable ? <ProfileUnavailable /> : <Loading />
    }
    return <Shell documentScroll={useDocumentScroll}>{children}</Shell>
  }

  if (guestSignInReturnTo) {
    return <GuestSignInKeepingSlot returnTo={guestSignInReturnTo}>{children}</GuestSignInKeepingSlot>
  }

  if (!canAccessPath(pathname)) {
    // A warm cache settles the store before the server answers, so denying here
    // would bounce verified members to `?gender=restricted` on every reload.
    // Wait for the real row before taking access away.
    if (isAuthenticated && !isProfileConfirmed) {
      if (!pathNeedsAuthOrVerify(pathname)) {
        return <Shell documentScroll={useDocumentScroll}>{children}</Shell>
      }
      return isProfileUnavailable ? <ProfileUnavailable /> : <Loading />
    }
    // `children` holds the root <Slot />; the router refuses to navigate while
    // it is unmounted, so keep it mounted (hidden) or the redirect never runs.
    return (
      <>
        <YStack display="none" aria-hidden>
          {children}
        </YStack>
        <SpaRedirect href={getDeniedRedirect(pathname)} />
      </>
    )
  }

  return <Shell documentScroll={useDocumentScroll}>{children}</Shell>
}
