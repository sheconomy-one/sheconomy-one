import { forwardRef, useEffect, useMemo, useState } from 'react'
import { Image as ExpoImage } from 'expo-image'
import { type StyleProp, type ViewStyle } from 'react-native'
import type { GetProps } from 'tamagui'
import { YStack } from 'tamagui'
import { SizableText } from '~/components/ui/Text'
import { BRAND_THEME } from '~/config/tokens'
import { avatarSrcCandidates } from '~/lib/media/avatar-src'

export { normalizeAvatarSrc } from '~/lib/media/avatar-src'

/** How long a resized avatar may stall before the original photo is tried. */
const AVATAR_STALL_MS = 8_000

type SizeToken = '$1' | '$2' | '$2.5' | '$3' | '$4' | '$5' | '$6' | '$7' | '$8' | '$10'

export type AvatarProps = Omit<GetProps<typeof YStack>, 'size'> & {
  src?: string | null
  name?: string
  size?: SizeToken | number
  /** Show a subtle ring — useful for active states and profile chrome. */
  ring?: boolean
}

/** Token size → px used for a reliable cover crop. */
const AVATAR_PX: Record<SizeToken, number> = {
  $1: 20,
  $2: 24,
  '$2.5': 28,
  $3: 28,
  $4: 36,
  $5: 44,
  $6: 52,
  $7: 60,
  $8: 72,
  $10: 96,
}

function resolvePx(size: SizeToken | number | undefined): number {
  if (typeof size === 'number' && Number.isFinite(size) && size > 0) return size
  if (typeof size === 'string' && size in AVATAR_PX) return AVATAR_PX[size as SizeToken]
  return AVATAR_PX.$6
}

/**
 * Initials-fallback avatar — pass `name` to auto-derive the fallback text.
 *
 * Uses expo-image on all platforms for cache + consistent cover crop.
 * Initials sit under the photo until it loads.
 */
export const Avatar = forwardRef<any, AvatarProps>(function Avatar(
  { src, name, size = '$6', ring = false, borderWidth, borderColor, style, ...props },
  ref,
) {
  const px = resolvePx(size)
  const candidates = useMemo(() => avatarSrcCandidates(src, px), [src, px])
  const sourceKey = candidates[0]
  // Key attempts to the current source so a new src starts over
  // without an effect that can fight image onError and loop.
  const [attempt, setAttempt] = useState<{ key: string; index: number } | null>(null)
  const [loadedFor, setLoadedFor] = useState<string | null>(null)

  const index = attempt && attempt.key === sourceKey ? attempt.index : 0
  const activeSrc = candidates[index]
  const loaded = Boolean(activeSrc) && loadedFor === activeSrc
  const showImage = !!activeSrc

  const advance = () => {
    if (!sourceKey) return
    setAttempt((prev) => {
      const current = prev && prev.key === sourceKey ? prev.index : 0
      return current === index ? { key: sourceKey, index: index + 1 } : prev
    })
  }

  useEffect(() => {
    if (!sourceKey || !activeSrc || loaded || index >= candidates.length - 1) return
    const timer = setTimeout(() => {
      setAttempt((prev) => {
        const current = prev && prev.key === sourceKey ? prev.index : 0
        return current === index ? { key: sourceKey, index: index + 1 } : prev
      })
    }, AVATAR_STALL_MS)
    return () => clearTimeout(timer)
  }, [activeSrc, candidates.length, index, loaded, sourceKey])

  const trimmedName = name?.trim() || ''
  const initials = trimmedName
    ? trimmedName
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => Array.from(part)[0]?.toUpperCase())
        .join('') || Array.from(trimmedName)[0]?.toUpperCase() || ''
    : ''

  const ringWidth = ring ? 2 : 0
  const outerBorderWidth =
    typeof borderWidth === 'number' ? borderWidth : ringWidth
  const outerBorderColor = borderColor ?? (ring ? '$color8' : 'transparent')
  const imageSource = useMemo(
    () => (activeSrc ? { uri: activeSrc } : null),
    [activeSrc],
  )

  return (
    <YStack
      ref={ref}
      theme={BRAND_THEME}
      // Explicit relative positioning: on web the absolute-inset fallback and
      // photo layers would otherwise anchor to the page, not this circle.
      position="relative"
      width={px}
      height={px}
      borderRadius={999}
      overflow="hidden"
      borderWidth={outerBorderWidth}
      borderColor={outerBorderColor}
      backgroundColor="$color4"
      alignItems="center"
      justifyContent="center"
      flexShrink={0}
      style={style as StyleProp<ViewStyle>}
      {...props}
    >
      <YStack
        position="absolute"
        top={0}
        right={0}
        bottom={0}
        left={0}
        zIndex={0}
        alignItems="center"
        justifyContent="center"
        backgroundColor="$color4"
        opacity={showImage && loaded ? 0 : 1}
        pointerEvents="none"
      >
        <SizableText
          fontWeight="700"
          color="$color11"
          letterSpacing={0.3}
          fontSize={Math.max(11, Math.round(px * 0.34))}
        >
          {initials || '?'}
        </SizableText>
      </YStack>

      {showImage && imageSource ? (
        <ExpoImage
          key={activeSrc}
          // Object form is more reliable for file:// and remote URLs on native.
          source={imageSource}
          accessibilityLabel={name || 'Avatar'}
          alt={name || 'Avatar'}
          recyclingKey={activeSrc}
          cachePolicy="memory-disk"
          contentFit="cover"
          transition={0}
          onLoad={() => {
            if (activeSrc) setLoadedFor(activeSrc)
          }}
          onDisplay={() => {
            if (activeSrc) setLoadedFor(activeSrc)
          }}
          onError={advance}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: px,
            height: px,
            zIndex: 1,
          }}
        />
      ) : null}
    </YStack>
  )
})

Avatar.displayName = 'Avatar'
