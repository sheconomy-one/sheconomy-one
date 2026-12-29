import { isCallAudioOwned } from '~/lib/media/call-audio-owner'
import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'
import type { AudioPlaybackState } from '~/chat/hooks/useAudioPlayback'

export type { AudioPlaybackState }

type NativePlayer = {
  play: () => void
  pause: () => void
  remove: () => void
  seekTo: (seconds: number) => Promise<void>
  playing: boolean
  currentTime: number
  duration: number
}

/** Only one voice note plays at a time. */
let stopActivePlayback: (() => void) | null = null

export function useAudioPlayback(url: string | null): AudioPlaybackState {
  const playerRef = useRef<NativePlayer | null>(null)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const busyRef = useRef(false)
  const generationRef = useRef(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [positionMs, setPositionMs] = useState(0)
  const [durationMs, setDurationMs] = useState(0)

  const stopTicking = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }
  }, [])

  const pause = useCallback(() => {
    stopTicking()
    try {
      playerRef.current?.pause()
    } catch {
      // Player already released.
    }
    if (stopActivePlayback === pause) stopActivePlayback = null
    setIsPlaying(false)
  }, [stopTicking])

  const cleanup = useCallback(() => {
    generationRef.current += 1
    busyRef.current = false
    stopTicking()
    if (stopActivePlayback === pause) stopActivePlayback = null
    try {
      playerRef.current?.remove()
    } catch {
      // ignore
    }
    playerRef.current = null
  }, [pause, stopTicking])

  useEffect(() => {
    cleanup()
    setIsPlaying(false)
    setPositionMs(0)
    setDurationMs(0)
  }, [url, cleanup])

  useEffect(() => cleanup, [cleanup])

  useEffect(() => {
    if (!isPlaying) return
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') pause()
    })
    return () => sub.remove()
  }, [isPlaying, pause])

  const toggle = useCallback(async () => {
    if (!url || busyRef.current) return
    if (playerRef.current?.playing || intervalRef.current) {
      pause()
      return
    }
    busyRef.current = true
    const generation = generationRef.current
    try {
      let player = playerRef.current
      if (!player) {
        const { createAudioPlayer, setAudioModeAsync } = await import('expo-audio')
        if (generation !== generationRef.current) return
        if (!isCallAudioOwned()) {
          await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(
            () => undefined,
          )
        }
        if (generation !== generationRef.current) return
        player = createAudioPlayer(
          { uri: url },
          { keepAudioSessionActive: isCallAudioOwned() },
        ) as unknown as NativePlayer
        playerRef.current = player
      } else if (player.duration && player.currentTime >= player.duration - 0.05) {
        await player.seekTo(0)
        if (generation !== generationRef.current) return
      }

      if (stopActivePlayback && stopActivePlayback !== pause) stopActivePlayback()
      stopActivePlayback = pause
      player.play()
      setIsPlaying(true)

      const startedAt = Date.now()
      stopTicking()
      intervalRef.current = setInterval(() => {
        const active = playerRef.current
        if (!active) return
        const duration = active.duration || 0
        const current = active.currentTime || 0
        setDurationMs(duration * 1000)
        if (duration && current >= duration - 0.05) {
          pause()
          void active.seekTo(0).catch(() => undefined)
          setPositionMs(0)
          return
        }
        setPositionMs(current * 1000)
        // Give a freshly started stream time to buffer before trusting `playing`.
        if (!active.playing && Date.now() - startedAt > 3000 && (duration > 0 || Date.now() - startedAt > 10000)) {
          pause()
        }
      }, 300)
    } catch {
      if (generation === generationRef.current) {
        cleanup()
        setIsPlaying(false)
      }
    } finally {
      if (generation === generationRef.current) busyRef.current = false
    }
  }, [url, cleanup, pause, stopTicking])

  return { isPlaying, positionMs, durationMs, toggle: () => void toggle() }
}
