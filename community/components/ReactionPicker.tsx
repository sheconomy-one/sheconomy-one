import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Animated, Easing, Platform, Pressable } from 'react-native'

import { AppBottomSheet } from '~/components/ui/BottomSheet'
import { Text, XStack, YStack } from '~/components/ui/chrome'
import { REACTION_TYPES, type ReactionType } from '~/community/lib/constants'
import { useCommunityUi } from '~/community/lib/community-theme'
import { WebOnlyStyle } from '~/components/platform/WebOnlyStyle'
import { useAppLayout } from '~/hooks/useAppLayout'
import { OverlayDismiss } from '~/hooks/useOverlayDismiss'

type ReactionPickerProps = {
  visible: boolean
  onSelect: (type: ReactionType) => void
  onClose: () => void
}

/** Reaction picker — floating bar on desktop web, bottom sheet everywhere else. */
export function ReactionPicker({ visible, onSelect, onClose }: ReactionPickerProps) {
  const communityUi = useCommunityUi()
  const { isDesktop } = useAppLayout()
  if (!visible) return null
  const floating = Platform.OS === 'web' && isDesktop

  const bar = (
    <XStack
      backgroundColor={communityUi.cardBg}
      borderRadius={floating ? 28 : 999}
      paddingHorizontal={10}
      paddingVertical={8}
      gap={4}
      borderWidth={1}
      borderColor={communityUi.borderLight}
      alignItems="center"
      justifyContent="center"
      flexWrap="wrap"
      style={Platform.OS === 'web' ? { boxShadow: communityUi.reactionBarShadow } : undefined}
    >
      {REACTION_TYPES.map((reaction, index) => (
        <ReactionEmoji
          key={reaction.type}
          emoji={reaction.emoji}
          label={reaction.label}
          delayMs={index * 45}
          onPress={() => {
            onSelect(reaction.type)
            onClose()
          }}
        />
      ))}
    </XStack>
  )

  if (!floating) {
    return (
      <AppBottomSheet
        open={visible}
        onOpenChange={(next) => {
          if (!next) onClose()
        }}
        title="React"
        showHandle
        fitContent
        scrollable={false}
      >
        {bar}
      </AppBottomSheet>
    )
  }

  return (
    <>
      <OverlayDismiss onDismiss={onClose} />
      <OutsidePress onPress={onClose} />
      <FloatingBar onClose={onClose}>{bar}</FloatingBar>
    </>
  )
}

function FloatingBar({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [shift, setShift] = useState(0)
  useLayoutEffect(() => {
    const rect = ref.current?.getBoundingClientRect()
    if (!rect) return
    const overflow = rect.right - (window.innerWidth - 12)
    if (overflow > 0) setShift(-Math.min(overflow, Math.max(0, rect.left - 12)))
  }, [])
  return (
    <div
      ref={ref}
      data-reaction-picker="true"
      onMouseLeave={(event) => {
        const next = event.relatedTarget as Element | null
        if (next?.closest?.('[data-testid="reaction-trigger"]')) return
        onClose()
      }}
      style={{
        position: 'absolute',
        bottom: '100%',
        left: shift,
        paddingBottom: 8,
        width: Math.min(262, window.innerWidth - 24),
        zIndex: 99,
      }}
    >
      {children}
    </div>
  )
}

/** Closes the floating bar without covering the button that opened it. */
function OutsidePress({ onPress }: { onPress: () => void }) {
  const onPressRef = useRef(onPress)
  onPressRef.current = onPress
  useEffect(() => {
    const handle = (event: PointerEvent) => {
      const target = event.target as Element | null
      if (target?.closest?.('[data-reaction-picker="true"], [data-testid="reaction-trigger"]')) return
      onPressRef.current()
    }
    document.addEventListener('pointerdown', handle, true)
    return () => document.removeEventListener('pointerdown', handle, true)
  }, [])
  return null
}

function ReactionEmoji({
  emoji,
  label,
  delayMs,
  onPress,
}: {
  emoji: string
  label: string
  delayMs: number
  onPress: () => void
}) {
  const communityUi = useCommunityUi()
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setMounted(true), delayMs)
    return () => clearTimeout(timer)
  }, [delayMs])

  if (Platform.OS !== 'web') {
    return (
      <Pressable
        onPress={onPress}
        accessibilityLabel={label}
        accessibilityRole="button"
        hitSlop={2}
        style={({ pressed }) => ({
          width: 44,
          height: 44,
          borderRadius: 999,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: mounted ? 1 : 0,
          transform: [{ scale: pressed ? 1.25 : mounted ? 1 : 0.3 }],
        })}
      >
        <Text fontSize={28} lineHeight={34}>
          {emoji}
        </Text>
      </Pressable>
    )
  }

  return (
    <YStack
      alignItems="center"
      justifyContent="center"
      width={44}
      height={44}
      borderRadius={999}
      cursor="pointer"
      hoverStyle={{ transform: [{ scale: 1.35 }] }}
      onPress={onPress}
      {...(Platform.OS === 'web'
        ? { role: 'button' as const, 'aria-label': label }
        : { accessibilityLabel: label, accessibilityRole: 'button' as const })}
      opacity={mounted ? 1 : 0}
      transform={mounted ? [{ scale: 1 }, { translateY: 0 }] : [{ scale: 0.3 }, { translateY: 12 }]}
      style={
        Platform.OS === 'web'
          ? {
              transition: `transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.2s ease`,
            }
          : undefined
      }
    >
      <Text fontSize={28} lineHeight={32}>
        {emoji}
      </Text>
      <Text
        position="absolute"
        bottom={-18}
        fontSize={10}
        fontWeight="600"
        color={communityUi.textMuted}
        opacity={0}
        style={Platform.OS === 'web' ? { transition: 'opacity 0.15s' } : undefined}
        // @ts-expect-error web
        className="reaction-label"
      >
        {label}
      </Text>
    </YStack>
  )
}

export function ReactionBurst({ emoji, onDone }: { emoji: string; onDone: () => void }) {
  const onDoneRef = useRef(onDone)
  onDoneRef.current = onDone
  useEffect(() => {
    const timer = setTimeout(() => onDoneRef.current(), 700)
    return () => clearTimeout(timer)
  }, [])

  const rise = useRef(new Animated.Value(0)).current
  useEffect(() => {
    if (Platform.OS === 'web') return
    const animation = Animated.timing(rise, {
      toValue: 1,
      duration: 650,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    })
    animation.start()
    return () => animation.stop()
  }, [rise])

  if (Platform.OS !== 'web') {
    return (
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: -20,
          left: 0,
          right: 0,
          alignItems: 'center',
          zIndex: 100,
          opacity: rise.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1, 1, 0] }),
          transform: [
            { translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [0, -40] }) },
            { scale: rise.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.5, 1.3, 1] }) },
          ],
        }}
      >
        <Text fontSize={40} lineHeight={48}>
          {emoji}
        </Text>
      </Animated.View>
    )
  }

  return (
    <YStack
      position="absolute"
      top={-20}
      left={0}
      right={0}
      alignItems="center"
      zIndex={100}
      pointerEvents="none"
      opacity={1}
      style={
        Platform.OS === 'web'
          ? {
              animation: 'reactionBurst 0.7s ease forwards',
            }
          : undefined
      }
    >
      <Text fontSize={40}>{emoji}</Text>
      <WebOnlyStyle>{`
        @keyframes reactionBurst {
          0% { transform: scale(0.5); opacity: 1; }
          50% { transform: scale(1.4) translateY(-24px); opacity: 1; }
          100% { transform: scale(1) translateY(-40px); opacity: 0; }
        }
      `}</WebOnlyStyle>
    </YStack>
  )
}
