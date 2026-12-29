import { Platform } from 'react-native'
import { usePathname } from 'one'

import { AI_NAME } from '~/config/brand'
import { useComposerState } from '~/community/lib/composer-store'
import { SherpaMark } from '~/components/ai/SherpaMark'
import { YStack } from '~/components/ui/chrome'
import { radius } from '~/config/tokens'
import { useAppLayout } from '~/hooks/useAppLayout'
import { useKeyboardVisible } from '~/hooks/useKeyboardVisible'
import {
  isAdminPath,
  isCartPath,
  isChatConversationPath,
  isChatPath,
  isCoWorkMeetingRoomPath,
  isCreatePostPath,
  isListingPath,
  isShopPath,
} from '~/lib/routes'
import { useInstantMeetingSession } from '~/co-work/lib/instant-meeting-session'
import { useGlobalSession } from '~/lib/session/global-session'
import { useAppUi } from '~/lib/theme/useAppUi'
import { useAiAssistOptional } from '~/providers/ai-assist-context'

/** Space to clear ChatListPane’s “new message” FAB (58px) + gap. */
const CHAT_COMPOSE_FAB_CLEARANCE = 72
/** Space to clear a conversation’s message composer and quick replies. */
const CHAT_COMPOSER_CLEARANCE = 176

/**
 * Floating entry for the AI assistant on desktop and on screens without the
 * mobile bottom dock. Docked screens open SHERPA from the bottom tab bar.
 * On the chat inbox list it stacks above the compose FAB so the two don’t overlap.
 * Hidden while composing a post so it cannot cover the Post button.
 */
export function AiAssistFab() {
  const ui = useAppUi()
  const pathname = usePathname()
  const assist = useAiAssistOptional()
  const { open: composerOpen } = useComposerState()
  const { isDesktop, mobileTabBarOffset, safeRight, safeBottom } = useAppLayout()
  const instantMeeting = useInstantMeetingSession()
  const globalSession = useGlobalSession()
  const keyboardVisible = useKeyboardVisible()
  const instantFullscreen =
    !!instantMeeting &&
    globalSession?.presentation !== 'minimized' &&
    globalSession?.presentation !== 'pip'

  if (
    !assist ||
    assist.open ||
    composerOpen ||
    isCreatePostPath(pathname ?? '') ||
    isCartPath(pathname ?? '') ||
    isListingPath(pathname ?? '') ||
    isShopPath(pathname ?? '') ||
    isAdminPath(pathname ?? '') ||
    isCoWorkMeetingRoomPath(pathname ?? '') ||
    instantFullscreen ||
    keyboardVisible
  ) {
    return null
  }

  const { openAssist } = assist

  // Mobile chat list also shows the PenSquare compose FAB at the same corner.
  const stackAboveChatCompose =
    !isDesktop && isChatPath(pathname) && !isChatConversationPath(pathname)

  const bottom = isChatConversationPath(pathname)
    ? safeBottom + CHAT_COMPOSER_CLEARANCE
    : (isDesktop
        ? Math.max(safeBottom, 24)
        : Math.max(mobileTabBarOffset + 12, safeBottom + 12)) +
      (stackAboveChatCompose ? CHAT_COMPOSE_FAB_CLEARANCE : 0)
  const right = Math.max(safeRight, 16)

  return (
    <YStack
      // Fixed to the viewport on web so it doesn't scroll with page content.
      // Absolute on native (relative to the app shell, which doesn't window-scroll).
      position={Platform.OS === 'web' ? ('fixed' as never) : 'absolute'}
      bottom={bottom}
      right={right}
      width={52}
      height={52}
      borderRadius={radius.pill}
      backgroundColor={ui.brand}
      alignItems="center"
      justifyContent="center"
      cursor="pointer"
      zIndex={40}
      elevation={Platform.OS === 'android' ? 6 : undefined}
      shadowColor="#000"
      shadowOpacity={0.18}
      shadowRadius={10}
      shadowOffset={{ width: 0, height: 4 }}
      hoverStyle={{ opacity: 0.92 }}
      pressStyle={{ scale: 0.94, opacity: 0.9 }}
      animation="quick"
      role="button"
      aria-label={`Ask ${AI_NAME}`}
      onPress={() => openAssist()}
    >
      <SherpaMark size={22} color={ui.onBrand} />
    </YStack>
  )
}
