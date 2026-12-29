import { usePathname } from 'one'
import { lazy, Suspense, useState, type ReactNode } from 'react'

import { MobileTabBarItem } from '~/components/navigation/app/MobileTabBarItem'
import { Avatar } from '~/components/ui/Avatar'
import { Icons, Text, XStack, YStack } from '~/components/ui/chrome'
import { buildSignInUrl } from '~/lib/auth/redirect'
import { importSocialProfileHints } from '~/features/auth/services/social-profile-hints'
import { useProfile } from '~/hooks/useProfile'
import { normalizeStoredAvatarSrc } from '~/lib/media/avatar-src'
import { useAppUi } from '~/lib/theme/useAppUi'

import { BRAND_NAME } from '~/config/brand'

const AuthGuestMenuContent = lazy(() =>
  import('~/components/auth/AuthAccountMenu').then((module) => ({
    default: module.AuthGuestMenuContent,
  })),
)
const AuthUserMenuContent = lazy(() =>
  import('~/components/auth/AuthAccountMenu').then((module) => ({
    default: module.AuthUserMenuContent,
  })),
)
const AppBottomSheet = lazy(() =>
  import('~/components/ui/BottomSheet').then((module) => ({
    default: module.AppBottomSheet,
  })),
)

type AuthAccountButtonProps = {
  variant?: 'header' | 'tab'
  /** Icon-only header chip on narrow screens. */
  compact?: boolean
  isFocused?: boolean
  activeColor?: string
  inactiveColor?: string
  activePillBg?: string
  surfaceColor?: string
  tabLabel?: string
  showTabLabel?: boolean
}

/**
 * Cross-platform account control — sign-in chip or avatar menu.
 * Header + tab: bottom sheet account drawer on all platforms.
 */
export function AuthAccountButton({
  variant = 'header',
  compact = false,
  isFocused = false,
  activeColor,
  inactiveColor,
  activePillBg = 'transparent',
  surfaceColor,
  tabLabel = 'You',
  showTabLabel = true,
}: AuthAccountButtonProps) {
  const ui = useAppUi()
  const pathname = usePathname()
  const { isAuthenticated, isLoading, profile, user } = useProfile()
  const showSignedInChrome = isAuthenticated || isLoading
  const [menuOpen, setMenuOpen] = useState(false)

  const signInHref = buildSignInUrl(pathname)
  const hints = profile ? null : importSocialProfileHints(user)
  const displayName = profile?.full_name || profile?.username || hints?.fullName || 'Account'
  const avatarUrl = profile ? profile.avatar_url : normalizeStoredAvatarSrc(hints?.avatarUrl)

  const trigger =
    variant === 'tab' ? (
      <MobileTabBarItem
        flex={1}
        minWidth={0}
        width="100%"
        alignSelf="stretch"
        label={showSignedInChrome ? tabLabel : 'Sign in'}
        showLabel={showTabLabel}
        isFocused={isFocused}
        activeColor={activeColor ?? ui.brand}
        inactiveColor={inactiveColor ?? ui.icon}
        activePillBg={activePillBg}
        badgeBorderColor={surfaceColor}
        onPress={() => setMenuOpen(true)}
        accessibilityLabel={showSignedInChrome ? 'Account menu' : 'Sign in'}
      >
        {showSignedInChrome ? (
          <YStack
            borderWidth={isFocused ? 2 : 1.5}
            borderColor={isFocused ? (activeColor ?? ui.brand) : 'rgba(143,115,128,0.35)'}
            borderRadius={999}
            padding={1}
          >
            <Avatar name={displayName} src={avatarUrl ?? undefined} size="$2.5" />
          </YStack>
        ) : (
          <Icons.User
            size={isFocused ? 24 : 22}
            color={isFocused ? (activeColor ?? ui.brand) : (inactiveColor ?? ui.icon)}
            strokeWidth={isFocused ? 2.4 : 1.85}
          />
        )}
      </MobileTabBarItem>
    ) : (
      <HeaderTrigger
        isAuthenticated={showSignedInChrome}
        displayName={displayName}
        avatarUrl={avatarUrl}
        ui={ui}
        compact={compact}
      />
    )

  const menuContent = menuOpen ? (
    <Suspense fallback={null}>
      {isAuthenticated ? (
        <AuthUserMenuContent onClose={() => setMenuOpen(false)} />
      ) : (
        <AuthGuestMenuContent onClose={() => setMenuOpen(false)} signInHref={signInHref} />
      )}
    </Suspense>
  ) : null

  if (variant === 'header') {
    return (
      <>
        <XStack
          cursor="pointer"
          pressStyle={{ opacity: 0.85 }}
          animation="quick"
          onPress={() => setMenuOpen(true)}
          role="button"
          aria-label={showSignedInChrome ? 'Account menu' : 'Sign in'}
        >
          {trigger}
        </XStack>
        {menuOpen ? (
          <AccountSheet open={menuOpen} onOpenChange={setMenuOpen} title="Account">
            {menuContent}
          </AccountSheet>
        ) : null}
      </>
    )
  }

  return (
    <YStack flex={1} minWidth={0} width="100%" alignSelf="stretch">
      {trigger}
      {menuOpen ? (
        <AccountSheet open={menuOpen} onOpenChange={setMenuOpen} title="Account">
          {menuContent}
        </AccountSheet>
      ) : null}
    </YStack>
  )
}

/** @deprecated Use AuthAccountButton */
export const AuthButton = AuthAccountButton

function HeaderTrigger({
  isAuthenticated,
  displayName,
  avatarUrl,
  ui,
  compact = false,
}: {
  isAuthenticated: boolean
  displayName: string
  avatarUrl?: string | null
  ui: ReturnType<typeof useAppUi>
  compact?: boolean
}) {
  if (isAuthenticated) {
    return (
      <YStack
        width={40}
        height={40}
        borderRadius={999}
        alignItems="center"
        justifyContent="center"
        borderWidth={1.5}
        borderColor={ui.borderSubtle}
        hoverStyle={{ borderColor: ui.brand }}
        pointerEvents="none"
      >
        <Avatar name={displayName} src={avatarUrl ?? undefined} size="$3" />
      </YStack>
    )
  }

  return (
    <XStack
      width={compact ? 38 : undefined}
      height={40}
      paddingHorizontal={compact ? 0 : '$3'}
      borderRadius={999}
      borderWidth={1}
      borderColor={ui.borderSubtle}
      backgroundColor={ui.surfaceHover}
      alignItems="center"
      justifyContent="center"
      gap="$2"
      hoverStyle={{ backgroundColor: ui.chipHover }}
      aria-label={`Sign in to ${BRAND_NAME}`}
    >
      <Icons.CircleUser size={20} color={ui.text} />
      {compact ? null : (
        <Text fontSize={13} fontWeight="700" color={ui.text}>
          Sign in
        </Text>
      )}
    </XStack>
  )
}

function AccountSheet({
  open,
  onOpenChange,
  title,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  children: ReactNode
}) {
  return (
    <Suspense fallback={null}>
      <AppBottomSheet open={open} onOpenChange={onOpenChange} title={title} scrollable>
        {children}
      </AppBottomSheet>
    </Suspense>
  )
}
