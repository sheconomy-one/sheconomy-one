import { useEventListener } from 'expo'
import { isCallAudioOwned } from '~/lib/media/call-audio-owner'
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio'
import { useVideoPlayer, VideoView } from 'expo-video'
import { useEffect, useRef, useState } from 'react'
import { AppState, Image } from 'react-native'

import { Button, Text, XStack, YStack } from '~/components/ui/chrome'
import { useAppUi } from '~/lib/theme/useAppUi'

type NativeVideoFileProps = {
  uri: string
  posterUri?: string | null
  autoPlay?: boolean
  muted?: boolean
  loop?: boolean
  /** When true, pauses playback (e.g. hold-to-pause in story viewer). */
  paused?: boolean
  nativeControls?: boolean
  /** Fill the parent instead of using a 16:9 frame. */
  fill?: boolean
  onEnded?: () => void
  onDurationMs?: (durationMs: number) => void
}

export function NativeVideoFile({
  uri,
  posterUri = null,
  autoPlay = false,
  muted = false,
  loop = false,
  paused = false,
  nativeControls = true,
  fill = false,
  onEnded,
  onDurationMs,
}: NativeVideoFileProps) {
  const player = useVideoPlayer({ uri, useCaching: true }, (instance) => {
    instance.loop = loop
    instance.muted = muted
  })
  const [failed, setFailed] = useState(false)
  const onEndedRef = useRef(onEnded)
  onEndedRef.current = onEnded
  const onDurationMsRef = useRef(onDurationMs)
  onDurationMsRef.current = onDurationMs

  const reportDuration = (duration: number) => {
    if (Number.isFinite(duration) && duration > 0) {
      onDurationMsRef.current?.(Math.round(duration * 1000))
    }
  }

  useEffect(() => {
    setFailed(false)
    try {
      reportDuration(player.duration)
    } catch {
      // Player already released.
    }
  }, [player])

  useEffect(() => {
    try {
      player.muted = muted
      player.loop = loop
    } catch {
      // Player already released.
    }
  }, [loop, muted, player])

  useEffect(() => {
    if (paused) {
      try {
        player.pause()
      } catch {
        // Ignore pause failures.
      }
      return
    }
    if (!autoPlay) return
    try {
      player.play()
    } catch {
      // Autoplay may be blocked until user gesture on some devices.
    }
  }, [autoPlay, paused, player])

  useEventListener(player, 'sourceLoad', ({ duration }) => {
    reportDuration(duration)
  })

  useEventListener(player, 'statusChange', ({ status }) => {
    if (status === 'error') setFailed(true)
    if (status === 'readyToPlay') {
      setFailed(false)
      reportDuration(player.duration)
    }
  })

  useEventListener(player, 'playToEnd', () => {
    onEndedRef.current?.()
  })

  return (
    <YStack
      width="100%"
      {...(fill ? { flex: 1, minHeight: 0 } : { aspectRatio: 16 / 9 })}
      borderRadius={12}
      overflow="hidden"
      backgroundColor="#000"
    >
      {posterUri && !autoPlay ? (
        <Image
          source={{ uri: posterUri }}
          style={{ width: '100%', height: '100%', position: 'absolute' }}
          resizeMode="cover"
        />
      ) : null}
      <VideoView
        player={player}
        style={{ width: '100%', height: '100%' }}
        nativeControls={nativeControls}
        contentFit="contain"
      />
      {failed ? (
        <YStack
          position="absolute"
          top={0}
          left={0}
          right={0}
          bottom={0}
          alignItems="center"
          justifyContent="center"
          gap="$2"
          padding="$3"
          backgroundColor="#000"
        >
          <Text color="white" fontSize={13} textAlign="center">
            This video could not be played.
          </Text>
          <Button
            size="$2"
            onPress={() => {
              setFailed(false)
              void player
                .replaceAsync({ uri, useCaching: true })
                .then(() => {
                  if (autoPlay && !paused) player.play()
                })
                .catch(() => setFailed(true))
            }}
          >
            Try again
          </Button>
        </YStack>
      ) : null}
    </YStack>
  )
}

type NativeAudioFileProps = {
  uri: string
  autoPlay?: boolean
  onEnded?: () => void
}

function formatTime(seconds: number) {
  const total = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

export function NativeAudioFile({ uri, autoPlay = false, onEnded }: NativeAudioFileProps) {
  const ui = useAppUi()
  const [inCall] = useState(isCallAudioOwned)
  const player = useAudioPlayer(uri, { keepAudioSessionActive: inCall })
  const status = useAudioPlayerStatus(player)
  const onEndedRef = useRef(onEnded)
  onEndedRef.current = onEnded

  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const play = async () => {
    if (!isCallAudioOwned()) {
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined)
    }
    if (!mounted.current) return
    try {
      if (player.duration > 0 && player.currentTime >= player.duration - 0.1) {
        await player.seekTo(0)
      }
      player.play()
    } catch {
      // Player already released.
    }
  }

  useEffect(() => {
    if (autoPlay) void play()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- start once per player
  }, [autoPlay, player])

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'background') return
      try {
        player.pause()
      } catch {
        // Player already released.
      }
    })
    return () => sub.remove()
  }, [player])

  useEventListener(player, 'playbackStatusUpdate', ({ didJustFinish }) => {
    if (!didJustFinish) return
    void player.seekTo(0).catch(() => undefined)
    onEndedRef.current?.()
  })

  const progress = status.duration > 0 ? Math.min(1, status.currentTime / status.duration) : 0

  return (
    <XStack width="100%" borderRadius={12} padding="$2" gap="$3" alignItems="center">
      <Button
        size="$3"
        onPress={() => {
          if (status.playing) {
            try {
              player.pause()
            } catch {
              // Player already released.
            }
            return
          }
          void play()
        }}
      >
        {status.playing ? 'Pause' : 'Play audio'}
      </Button>
      <YStack flex={1} gap="$1" minWidth={0}>
        <YStack height={4} borderRadius={2} backgroundColor={ui.borderSubtle} overflow="hidden">
          <YStack height={4} width={`${Math.round(progress * 100)}%`} backgroundColor={ui.brand} />
        </YStack>
        <Text fontSize={12} color={ui.textMuted}>
          {formatTime(status.currentTime)} / {formatTime(status.duration)}
        </Text>
      </YStack>
    </XStack>
  )
}
