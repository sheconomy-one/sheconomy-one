import { createElement, useState } from 'react'
import { Platform } from 'react-native'
import { useStableWindowDimensions } from '~/hooks/useStableWindowDimensions'

import type { PostMediaItem } from '~/community/lib/post-media'
import { isVideoMediaUrl } from '~/community/lib/post-media'
import { isGifUrl } from '~/community/lib/giphy'
import { AutoplayVideo } from '~/components/media/AutoplayVideo'
import { NativeVideoFile } from '~/lib/native/NativeMediaPlayers'
import { parseVideoProvider } from '~/lib/link-preview'
import { getVideoPosterUrl, videoSrcWithFirstFrame } from '~/lib/media/video-thumbnail'
import {
  feedImageFrameHeight,
  feedImageNeedsCover,
  feedVideoFrameHeight,
} from '~/lib/media/responsive-frame'
import { Icons, Image, YStack } from '~/components/ui/chrome'
import { rewriteSupabasePublicUrlToCdn } from '~/lib/media/cdn-url'

type PostMediaSlideProps = {
  item: PostMediaItem
  /** Pixel width; omit or pass 0 with `fill` to stretch to parent. */
  width?: number
  height: number
  fit?: 'cover' | 'contain'
  /** Stretch to 100% of parent width (single-media cards). */
  fill?: boolean
  /** Optional poster override (e.g. companion image on the same post). */
  posterUrl?: string | null
  /**
   * Feed / rails: LinkedIn-style muted autoplay when in view.
   * Lightbox / detail can set false for explicit click-to-play with controls.
   */
  autoplayInView?: boolean
  /**
   * When true (default for contain+fill images), frame height follows the
   * media aspect ratio within [minHeight, height] so photos aren't cropped.
   */
  responsive?: boolean
  /** Above-the-fold / first visible slide — eager + high fetch priority. */
  priority?: boolean
}

function aspectFromLoadEvent(event: unknown): number | null {
  if (!event || typeof event !== 'object') return null
  const payload = event as {
    source?: { width?: number; height?: number }
    nativeEvent?: {
      source?: { width?: number; height?: number }
      target?: { naturalWidth?: number; naturalHeight?: number; width?: number; height?: number }
    }
    currentTarget?: { naturalWidth?: number; naturalHeight?: number }
    target?: { naturalWidth?: number; naturalHeight?: number; width?: number; height?: number }
  }
  const source = payload.source ?? payload.nativeEvent?.source
  const sourceW = source?.width
  const sourceH = source?.height
  if (sourceW && sourceH && sourceW > 0 && sourceH > 0) return sourceW / sourceH

  const target = payload.currentTarget ?? payload.target ?? payload.nativeEvent?.target
  const w = target?.naturalWidth || target?.width
  const h = target?.naturalHeight || target?.height
  if (!w || !h || w <= 0 || h <= 0) return null
  return w / h
}

/** Renders one image or video slide for post carousels / single media. */
export function PostMediaSlide({
  item,
  width = 0,
  height,
  fit = 'contain',
  fill = false,
  posterUrl = null,
  autoplayInView = true,
  responsive,
  priority = false,
}: PostMediaSlideProps) {
  const frameWidth = fill || !width ? '100%' : width
  const [manualPlay, setManualPlay] = useState(false)
  const { width: windowWidth, height: windowHeight } = useStableWindowDimensions()
  const [layoutWidth, setLayoutWidth] = useState(width > 0 ? width : windowWidth)
  const [aspect, setAspect] = useState<number | null>(null)
  const mediaUrl = rewriteSupabasePublicUrlToCdn(item.url)
  const provider = parseVideoProvider(mediaUrl)
  const isEmbedOrVideo = item.kind === 'video' || !!provider || isVideoMediaUrl(mediaUrl)
  const useResponsive =
    responsive ?? (fill && !isEmbedOrVideo)
  const responsiveHeight = feedImageFrameHeight(
    layoutWidth,
    aspect,
    Math.round(Math.max(windowHeight, 1) * 0.85),
  )
  const videoHeight = fill || !height ? feedVideoFrameHeight(layoutWidth) : height
  const frameHeight = isEmbedOrVideo
    ? fill
      ? videoHeight
      : height
    : useResponsive
      ? responsiveHeight
      : height
  const imageFit =
    useResponsive && feedImageNeedsCover(layoutWidth, aspect) ? 'cover' : fit
  // Match listing-card buckets so community photos reuse the same small cache.
  const displayWidth = Math.min(Math.max(Math.round(layoutWidth || 320), 320), 480)
  const onFrameLayout = (event: { nativeEvent: { layout: { width: number } } }) => {
    const next = event.nativeEvent.layout.width
    if (next > 0 && Math.abs(next - layoutWidth) > 1) setLayoutWidth(next)
  }

  if (isEmbedOrVideo) {
    const poster = getVideoPosterUrl(mediaUrl, posterUrl)
    // Prefer watch/page URL so AutoplayVideo can derive YouTube id + poster.
    const playSrc = mediaUrl

    // LinkedIn-style: muted autoplay when the slide is in view.
    if (autoplayInView) {
      return (
        <YStack
          width={frameWidth}
          height={frameHeight}
          backgroundColor="#000"
          overflow="hidden"
          onLayout={onFrameLayout}
        >
          <AutoplayVideo
            src={playSrc}
            posterUrl={poster}
            height={frameHeight}
            objectFit={fit}
            autoplayInView
          />
        </YStack>
      )
    }

    if (!manualPlay) {
      return (
        <YStack
          width={frameWidth}
          height={frameHeight}
          position="relative"
          alignItems="center"
          justifyContent="center"
          backgroundColor="#000"
          overflow="hidden"
          cursor="pointer"
          onPress={() => setManualPlay(true)}
          onLayout={onFrameLayout}
          aria-label="Play video"
        >
          {poster ? (
            <Image
              src={poster}
              width="100%"
              height="100%"
              displayWidth={displayWidth}
              objectFit={fit}
              alt=""
              loading="eager"
              fetchPriority={priority ? 'high' : 'auto'}
            />
          ) : Platform.OS === 'web' ? (
            <video
              src={videoSrcWithFirstFrame(mediaUrl)}
              muted
              playsInline
              preload={priority ? 'metadata' : 'none'}
              style={{ width: '100%', height: '100%', objectFit: fit, backgroundColor: '#000' }}
            />
          ) : (
            <YStack flex={1} width="100%" height="100%" backgroundColor="#111" />
          )}
          <YStack
            position="absolute"
            width={56}
            height={56}
            borderRadius={999}
            alignItems="center"
            justifyContent="center"
            backgroundColor="rgba(0,0,0,0.55)"
            borderWidth={1}
            borderColor="rgba(255,255,255,0.35)"
          >
            <Icons.Play size={26} color="#fff" fill="#fff" />
          </YStack>
        </YStack>
      )
    }

    if (Platform.OS === 'web') {
      return (
        <YStack
          width={frameWidth}
          height={frameHeight}
          alignItems="center"
          justifyContent="center"
          backgroundColor="#000"
          onLayout={onFrameLayout}
        >
          {createElement('video', {
            src: videoSrcWithFirstFrame(mediaUrl),
            controls: true,
            playsInline: true,
            autoPlay: true,
            preload: 'metadata',
            poster: poster ?? undefined,
            style: { width: '100%', height: '100%', objectFit: fit, backgroundColor: '#000' },
          })}
        </YStack>
      )
    }

    return (
      <YStack
        width={frameWidth}
        height={frameHeight}
        alignItems="center"
        justifyContent="center"
        backgroundColor="#000"
        onLayout={onFrameLayout}
      >
        <NativeVideoFile uri={mediaUrl} posterUri={poster} autoPlay />
      </YStack>
    )
  }

  const image = (
    <Image
      src={mediaUrl}
      width={frameWidth}
      height={useResponsive ? '100%' : frameHeight}
      displayWidth={displayWidth}
      objectFit={imageFit}
      alt=""
      loading="eager"
      fetchPriority={priority ? 'high' : 'auto'}
      recyclingKey={mediaUrl}
      onLoad={(event) => {
        const next = aspectFromLoadEvent(event)
        if (next && next !== aspect) setAspect(next)
      }}
    />
  )

  if (useResponsive) {
    return (
      <YStack
        width={frameWidth}
        height={frameHeight}
        position="relative"
        alignItems="center"
        justifyContent="center"
        overflow="hidden"
        onLayout={onFrameLayout}
      >
        {image}
      </YStack>
    )
  }

  return (
    <YStack width={frameWidth} height={frameHeight} overflow="hidden" onLayout={onFrameLayout}>
      {image}
    </YStack>
  )
}
