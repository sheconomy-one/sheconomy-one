import { useEffect, useRef, useState } from 'react'
import { Platform } from 'react-native'

import { ReactionBurst, ReactionPicker } from '~/community/components/ReactionPicker'
import { REACTION_TYPES, type ReactionType } from '~/community/lib/constants'
import { useCommunityUi } from '~/community/lib/community-theme'
import { Icons, Text, XStack } from '~/components/ui/chrome'
import { useAppLayout } from '~/hooks/useAppLayout'

type PostLikeButtonProps = {
  isLiked: boolean
  reactionType: string | null
  reactionLabel: string
  isAuthenticated: boolean
  isReacting: boolean
  onQuickLike: () => void
  onPickReaction: (type: ReactionType) => void
  onRequireAuth: () => void
}

export function PostLikeButton({
  isLiked,
  reactionType,
  reactionLabel,
  isAuthenticated,
  isReacting,
  onQuickLike,
  onPickReaction,
  onRequireAuth,
}: PostLikeButtonProps) {
  const communityUi = useCommunityUi()
  const { isDesktop } = useAppLayout()
  const [pickerOpen, setPickerOpen] = useState(false)
  const [burstEmoji, setBurstEmoji] = useState<string | null>(null)
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const held = useRef(false)
  const touchedAt = useRef(0)
  const touchStart = useRef<{ x: number; y: number } | null>(null)
  const clearHold = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current)
    holdTimer.current = null
  }
  useEffect(() => clearHold, [])
  const activeReaction = REACTION_TYPES.find((item) => item.type === reactionType)
  const color = isLiked ? (activeReaction?.color ?? communityUi.brand) : communityUi.textMuted
  const Icon = isLiked && reactionType === 'like' ? Icons.ThumbsUp : Icons.ThumbsUp

  function openPicker() {
    if (!isAuthenticated) {
      onRequireAuth()
      return
    }
    setPickerOpen(true)
  }

  function handlePress() {
    clearHold()
    if (held.current) {
      held.current = false
      return
    }
    if (!isAuthenticated) {
      onRequireAuth()
      return
    }
    if (pickerOpen) setPickerOpen(false)
    onQuickLike()
  }

  function handleSelect(type: ReactionType) {
    const emoji = REACTION_TYPES.find((item) => item.type === type)?.emoji ?? '👍'
    setBurstEmoji(emoji)
    onPickReaction(type)
    setPickerOpen(false)
  }

  return (
    <XStack
      flex={1}
      flexShrink={1}
      minWidth={0}
      position="relative"
      alignItems="center"
      justifyContent="center"
      // @ts-expect-error web hover
      onMouseEnter={isDesktop && isAuthenticated ? () => setPickerOpen(true) : undefined}
      onMouseLeave={isDesktop ? () => setPickerOpen(false) : undefined}
    >
      {burstEmoji ? (
        <ReactionBurst emoji={burstEmoji} onDone={() => setBurstEmoji(null)} />
      ) : null}

      <ReactionPicker
        visible={pickerOpen}
        onSelect={handleSelect}
        onClose={() => setPickerOpen(false)}
      />

      <XStack
        flexDirection="column"
        alignItems="center"
        justifyContent="center"
        gap={2}
        paddingVertical={10}
        paddingHorizontal={2}
        borderRadius={4}
        flex={1}
        flexShrink={1}
        minWidth={0}
        opacity={isReacting ? 0.6 : 1}
        cursor="pointer"
        testID="reaction-trigger"
        {...(Platform.OS === 'web'
          ? { role: 'button' as const, 'aria-label': isLiked ? reactionLabel : 'Like' }
          : {
              accessibilityLabel: isLiked ? reactionLabel : 'Like',
              accessibilityRole: 'button' as const,
            })}
        hoverStyle={{ backgroundColor: communityUi.divider }}
        onPress={handlePress}
        {...(Platform.OS === 'web'
          ? {
              // Tamagui's web onLongPress fires on every click.
              onPressIn: (event: {
                type?: string
                touches?: ArrayLike<{ clientX: number; clientY: number }>
              }) => {
                if (event?.type === 'touchstart') {
                  touchedAt.current = Date.now()
                  const touch = event.touches?.[0]
                  touchStart.current = touch ? { x: touch.clientX, y: touch.clientY } : null
                }
                // Touch browsers replay a mouse event after the finger lifts.
                else if (Date.now() - touchedAt.current < 1500) return
                clearHold()
                held.current = false
                if (!isAuthenticated) return
                holdTimer.current = setTimeout(() => {
                  holdTimer.current = null
                  held.current = true
                  setPickerOpen(true)
                }, 400)
              },
              onPressOut: clearHold,
              onTouchMove: (event: unknown) => {
                const touch = (event as { touches?: ArrayLike<{ clientX: number; clientY: number }> })
                  .touches?.[0]
                const start = touchStart.current
                if (!touch || !start) return
                if (Math.hypot(touch.clientX - start.x, touch.clientY - start.y) > 10) clearHold()
              },
              onTouchCancel: clearHold,
            }
          : { delayLongPress: 400, onLongPress: openPicker })}
        // @ts-expect-error web - double click opens picker on desktop
        onDoubleClick={isDesktop ? openPicker : undefined}
      >
        {isLiked && reactionType && reactionType !== 'like' ? (
          <Text fontSize={18}>{activeReaction?.emoji}</Text>
        ) : (
          <Icon size={20} color={color} fill={isLiked ? color : 'transparent'} />
        )}
        <Text
          fontSize={11}
          fontWeight="600"
          color={color}
          numberOfLines={1}
          textAlign="center"
        >
          {isLiked ? reactionLabel : 'Like'}
        </Text>
      </XStack>
    </XStack>
  )
}