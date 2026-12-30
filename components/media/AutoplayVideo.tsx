import { createElement, useEffect, useId, useRef, useState } from 'react'
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native'
import Constants from 'expo-constants'
import { useVideoPlayer, VideoView } from 'expo-video'

import { resolveAppOrigin } from '~/config/app-origin'
import {
  claimAutoplay,
  releaseAutoplay,
  subscribeAutoplay,
} from '~/lib/media/autoplay-controller'
import { normalizePublicMediaUrl } from '~/lib/media/cdn-url'
import { parseVideoProvider } from '~/lib/link-preview'
import {
  extractYoutubeId,
  getVideoPosterUrl,
  videoSrcWithFirstFrame,
} from '~/lib/media/video-thumbnail'
import { useInView } from '~/hooks/useInView'
import {
  Icons,
  Image,
  Text,
  XStack,
  YStack,
} from '~/components/ui/chrome'
/** YouTube Error 153 fix — embedded players require `https://` + app package / bundle id. */
function youtubeEmbedReferer(): string {
  const bundleId =
    (Platform.OS === 'ios'
      ? Constants.expoConfig?.ios?.bundleIdentifier
      : Constants.expoConfig?.android?.package) || 'com.sheconomy.ecommerce'
  return `https://${bundleId}`
}

function buildYoutubeEmbedSrc(youtubeId: string, muted: boolean): string {
  const origin = encodeURIComponent(resolveAppOrigin())
  return (
    `https://www.youtube.com/embed/${youtubeId}` +
    `?autoplay=1&mute=${muted ? 1 : 0}&controls=0&loop=1&playlist=${youtubeId}` +
    `&playsinline=1&rel=0&modestbranding=1&enablejsapi=1&origin=${origin}`
  )
}

function withMutedAutoplay(url: string, muted: boolean): string {
  try {
    const next = new URL(url)
    next.searchParams.set('autoplay', '1')
    next.searchParams.set('mute', muted ? '1' : '0')
    next.searchParams.set('muted', muted ? '1' : '0')
    next.searchParams.set('playsinline', '1')
    next.searchParams.set('loop', '1')
    return next.toString()
  } catch {
    const join = url.includes('?') ? '&' : '?'
    return `${url}${join}autoplay=1&mute=${muted ? 1 : 0}&muted=${muted ? 1 : 0}&playsinline=1&loop=1`
  }
}

function looksLikeIframePlayer(url: string): boolean {
  return /youtube\.com\/embed|youtube-nocookie\.com\/embed|player\.vimeo\.com|\/embed\/|\/player\//i.test(
    url,
  )
}

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false)

  useEffect(() => {
    if (Platform.OS === 'web') {
      if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
      const media = window.matchMedia('(prefers-reduced-motion: reduce)')
      const sync = () => setReduced(media.matches)
      sync()
      media.addEventListener?.('change', sync)
      return () => media.removeEventListener?.('change', sync)
    }

    let alive = true
    void AccessibilityInfo.isReduceMotionEnabled?.()
      .then((enabled) => {
        if (alive) setReduced(enabled)
      })
      .catch(() => {})
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', setReduced)
    return () => {
      alive = false
      sub?.remove?.()
    }
  }, [])

  return reduced
}

type AutoplayVideoProps = {
  src: string
  posterUrl?: string | null
  /** Frame height; width fills parent. */
  height?: number | string
  aspectRatio?: number
  objectFit?: 'cover' | 'contain'
  /** LinkedIn-style muted autoplay when the player is in view (default true). */
  autoplayInView?: boolean
  borderRadius?: number
}

/**
 * LinkedIn-style video: muted autoplay when in view, pause when scrolled away,
 * exclusive (one at a time), unmute/mute toggle, loops while active.
 * YouTube/Vimeo watch URLs and direct files — web + iOS + Android (no `.native.tsx`).
 */
export function AutoplayVideo({
  src: rawSrc,
  posterUrl = null,
  height,
  aspectRatio = 16 / 9,
  objectFit = 'contain',
  autoplayInView = true,
  borderRadius = 0,
}: AutoplayVideoProps) {
  const src = normalizePublicMediaUrl(rawSrc) || rawSrc
  const reactId = useId()
  const playerId = `autoplay-${reactId}`
  // Measure a real RN View — Tamagui stacks don't reliably expose measureInWindow.
  // 0.4 so feed cards still start when the tab bar covers the lower edge.
  const { ref, inView } = useInView({ threshold: 0.4, enabled: autoplayInView })
  const [isActive, setIsActive] = useState(false)
  const [muted, setMuted] = useState(true)
  const [userPaused, setUserPaused] = useState(false)
  const [explicitPlay, setExplicitPlay] = useState(false)
  const reducedMotion = usePrefersReducedMotion()
  const cdnPoster = posterUrl ? normalizePublicMediaUrl(posterUrl) || posterUrl : null
  const poster = getVideoPosterUrl(src, cdnPoster)
  const provider = parseVideoProvider(src)
  const youtubeId =
    extractYoutubeId(src) ?? (provider?.provider === 'youtube' ? provider.id : null)
  const vimeoEmbed = provider?.provider === 'vimeo' ? provider.embed : null
  const genericEmbed =
    !youtubeId && !vimeoEmbed && looksLikeIframePlayer(src) ? src : null
  const canStartWithoutTap = !reducedMotion || explicitPlay

  useEffect(() => subscribeAutoplay((active) => setIsActive(active === playerId)), [playerId])

  useEffect(() => {
    if (!autoplayInView) return
    if (inView && !userPaused && canStartWithoutTap) {
      claimAutoplay(playerId)
      return
    }
    releaseAutoplay(playerId)
  }, [autoplayInView, canStartWithoutTap, inView, playerId, userPaused])

  useEffect(() => {
    return () => releaseAutoplay(playerId)
  }, [playerId])

  const shouldPlay = autoplayInView && isActive && !userPaused && canStartWithoutTap

  const frameStyle = {
    width: '100%' as const,
    height: typeof height === 'number' ? height : height === '100%' ? ('100%' as const) : undefined,
    aspectRatio: typeof height === 'number' ? undefined : aspectRatio,
    backgroundColor: '#000',
    overflow: 'hidden' as const,
    borderRadius,
    position: 'relative' as const,
  }

  return (
    <View ref={ref as never} style={frameStyle} collapsable={false}>
      {youtubeId ? (
        <YoutubeAutoplay
          youtubeId={youtubeId}
          title="Video"
          shouldPlay={shouldPlay}
          muted={muted}
          poster={poster}
        />
      ) : vimeoEmbed ? (
        <IframeAutoplay
          embedSrc={withMutedAutoplay(vimeoEmbed, muted)}
          title="Video"
          shouldPlay={shouldPlay}
          poster={poster}
        />
      ) : genericEmbed ? (
        <IframeAutoplay
          embedSrc={withMutedAutoplay(genericEmbed, muted)}
          title="Video"
          shouldPlay={shouldPlay}
          poster={poster}
        />
      ) : Platform.OS === 'web' ? (
        <WebFileAutoplay
          src={src}
          poster={poster}
          objectFit={objectFit}
          shouldPlay={shouldPlay}
          muted={muted}
        />
      ) : (
        <NativeFileAutoplay
          uri={src}
          posterUri={poster}
          shouldPlay={shouldPlay}
          muted={muted}
          objectFit={objectFit}
        />
      )}

      <XStack position="absolute" bottom={10} right={10} gap="$2" alignItems="center" zIndex={4}>
        <ControlChip
          label={muted ? 'Unmute' : 'Mute'}
          onPress={() => setMuted((value) => !value)}
          icon={muted ? Icons.VolumeX : Icons.Volume2}
        />
        <ControlChip
          label={userPaused || !shouldPlay ? 'Play' : 'Pause'}
          onPress={() => {
            if (userPaused) {
              setExplicitPlay(true)
              setUserPaused(false)
              claimAutoplay(playerId)
              return
            }
            if (shouldPlay) {
              setUserPaused(true)
              releaseAutoplay(playerId)
              return
            }
            setExplicitPlay(true)
            setUserPaused(false)
            claimAutoplay(playerId)
          }}
          icon={userPaused || !shouldPlay ? Icons.Play : Icons.Pause}
        />
      </XStack>
    </View>
  )
}

function ControlChip({
  label,
  onPress,
  icon: Icon,
}: {
  label: string
  onPress: () => void
  icon: typeof Icons.Play
}) {
  return (
    <XStack
      onPress={onPress}
      cursor="pointer"
      alignItems="center"
      gap={6}
      paddingHorizontal={10}
      paddingVertical={7}
      borderRadius={999}
      backgroundColor="rgba(0,0,0,0.62)"
      borderWidth={1}
      borderColor="rgba(255,255,255,0.28)"
      pressStyle={{ opacity: 0.85, scale: 0.97 }}
      aria-label={label}
    >
      <Icon size={14} color="#fff" />
      <Text fontSize={12} fontWeight="600" color="#fff">
        {label}
      </Text>
    </XStack>
  )
}

function YoutubeAutoplay({
  youtubeId,
  title,
  shouldPlay,
  muted,
  poster,
}: {
  youtubeId: string
  title: string
  shouldPlay: boolean
  muted: boolean
  poster: string | null
}) {
  if (!shouldPlay) {
    return poster ? (
      <Image src={poster} width="100%" height="100%" objectFit="cover" alt={title} />
    ) : (
      <YStack flex={1} backgroundColor="#111" />
    )
  }

  const embedSrc = buildYoutubeEmbedSrc(youtubeId, muted)

  if (Platform.OS === 'web') {
    return createElement('iframe', {
      key: embedSrc,
      src: embedSrc,
      title,
      allow:
        'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture',
      allowFullScreen: true,
      referrerPolicy: 'strict-origin-when-cross-origin',
      style: { width: '100%', height: '100%', border: 0, backgroundColor: '#000' },
    })
  }

  return <NativeYoutubeEmbed key={embedSrc} embedSrc={embedSrc} title={title} />
}

function IframeAutoplay({
  embedSrc,
  title,
  shouldPlay,
  poster,
}: {
  embedSrc: string
  title: string
  shouldPlay: boolean
  poster: string | null
}) {
  if (!shouldPlay) {
    return poster ? (
      <Image src={poster} width="100%" height="100%" objectFit="cover" alt={title} />
    ) : (
      <YStack flex={1} backgroundColor="#111" />
    )
  }

  if (Platform.OS === 'web') {
    return createElement('iframe', {
      key: embedSrc,
      src: embedSrc,
      title,
      allow:
        'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture',
      allowFullScreen: true,
      style: { width: '100%', height: '100%', border: 0, backgroundColor: '#000' },
    })
  }

  return <NativeIframeEmbed key={embedSrc} src={embedSrc} title={title} />
}

function NativeIframeEmbed({ src, title }: { src: string; title: string }) {
  const [WebView, setWebView] = useState<React.ComponentType<Record<string, unknown>> | null>(null)
  const isYoutube = /youtube\.com|youtu\.be|youtube-nocookie\.com/i.test(src)

  useEffect(() => {
    void import('react-native-webview').then((module) => setWebView(() => module.WebView as never))
  }, [])

  if (!WebView) return <YStack flex={1} backgroundColor="#111" />

  return (
    <WebView
      source={{
        uri: src,
        ...(isYoutube ? { headers: { Referer: youtubeEmbedReferer() } } : null),
      }}
      style={StyleSheet.absoluteFillObject}
      allowsFullscreenVideo
      allowsInlineMediaPlayback
      mediaPlaybackRequiresUserAction={false}
      javaScriptEnabled
      domStorageEnabled
      scrollEnabled={false}
      originWhitelist={['*']}
      setSupportMultipleWindows={false}
      accessibilityLabel={title}
    />
  )
}

/**
 * Native YouTube embed — loads the official /embed URL with an explicit Referer.
 * Missing Referer triggers YouTube "Error 153: Video player configuration error".
 */
function NativeYoutubeEmbed({ embedSrc, title }: { embedSrc: string; title: string }) {
  const [WebView, setWebView] = useState<React.ComponentType<Record<string, unknown>> | null>(null)

  useEffect(() => {
    void import('react-native-webview').then((module) => setWebView(() => module.WebView as never))
  }, [])

  if (!WebView) return <YStack flex={1} backgroundColor="#111" />

  return (
    <WebView
      source={{
        uri: embedSrc,
        headers: {
          Referer: youtubeEmbedReferer(),
        },
      }}
      style={StyleSheet.absoluteFillObject}
      allowsFullscreenVideo
      allowsInlineMediaPlayback
      mediaPlaybackRequiresUserAction={false}
      javaScriptEnabled
      domStorageEnabled
      scrollEnabled={false}
      nestedScrollEnabled={false}
      originWhitelist={['*']}
      setSupportMultipleWindows={false}
      accessibilityLabel={title}
    />
  )
}

function WebFileAutoplay({
  src,
  poster,
  objectFit,
  shouldPlay,
  muted,
}: {
  src: string
  poster: string | null
  objectFit: 'cover' | 'contain'
  shouldPlay: boolean
  muted: boolean
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null)

  useEffect(() => {
    const el = videoRef.current
    if (!el) return
    el.muted = muted
    if (shouldPlay) {
      void el.play().catch(() => {
        el.muted = true
        void el.play().catch(() => {})
      })
    } else {
      el.pause()
    }
  }, [shouldPlay, muted])

  return createElement('video', {
    ref: videoRef,
    src: videoSrcWithFirstFrame(src),
    muted,
    autoPlay: shouldPlay,
    playsInline: true,
    loop: true,
    preload: shouldPlay ? 'auto' : 'none',
    poster: poster ?? undefined,
    controls: false,
    style: {
      width: '100%',
      height: '100%',
      objectFit,
      backgroundColor: '#000',
    },
  })
}

function NativeFileAutoplay({
  uri,
  posterUri,
  shouldPlay,
  muted,
  objectFit,
}: {
  uri: string
  posterUri: string | null
  shouldPlay: boolean
  muted: boolean
  objectFit: 'cover' | 'contain'
}) {
  // Poster first. Creating the player downloads the video even while paused.
  if (!shouldPlay) {
    return posterUri ? (
      <Image src={posterUri} width="100%" height="100%" objectFit="cover" alt="" />
    ) : (
      <YStack flex={1} backgroundColor="#111" />
    )
  }
  return (
    <NativeFilePlayer uri={uri} muted={muted} objectFit={objectFit} />
  )
}

function NativeFilePlayer({
  uri,
  muted,
  objectFit,
}: {
  uri: string
  muted: boolean
  objectFit: 'cover' | 'contain'
}) {
  const player = useVideoPlayer({ uri, useCaching: true }, (instance) => {
    instance.loop = true
    instance.muted = true
  })

  useEffect(() => {
    player.muted = muted
  }, [muted, player])

  useEffect(() => {
    try {
      player.play()
    } catch {
      // ignore
    }
  }, [player])

  return (
    <VideoView
      player={player}
      style={{ width: '100%', height: '100%' }}
      nativeControls={false}
      contentFit={objectFit}
    />
  )
}
