import { useCallback, useEffect, useRef, useState } from 'react'
import type { AudioPlaybackState } from '~/chat/hooks/useAudioPlayback'

export type { AudioPlaybackState }

/** Only one voice note plays at a time. */
let activeAudio: HTMLAudioElement | null = null

export function useAudioPlayback(url: string | null): AudioPlaybackState {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [positionMs, setPositionMs] = useState(0)
  const [durationMs, setDurationMs] = useState(0)

  useEffect(() => {
    setIsPlaying(false)
    setPositionMs(0)
    setDurationMs(0)
    return () => {
      const audio = audioRef.current
      audioRef.current = null
      if (audio) {
        audio.pause()
        if (activeAudio === audio) activeAudio = null
      }
    }
  }, [url])

  const toggle = useCallback(() => {
    if (!url) return
    let audio = audioRef.current
    if (!audio) {
      const element = new Audio(url)
      const syncDuration = () => {
        if (audioRef.current !== element) return
        setDurationMs(Number.isFinite(element.duration) ? element.duration * 1000 : 0)
      }
      element.addEventListener('loadedmetadata', syncDuration)
      element.addEventListener('durationchange', syncDuration)
      element.addEventListener('timeupdate', () => {
        if (audioRef.current === element) setPositionMs(element.currentTime * 1000)
      })
      element.addEventListener('pause', () => {
        if (audioRef.current === element) setIsPlaying(false)
      })
      element.addEventListener('error', () => {
        if (audioRef.current !== element) return
        audioRef.current = null
        if (activeAudio === element) activeAudio = null
        setIsPlaying(false)
        setPositionMs(0)
      })
      element.addEventListener('ended', () => {
        if (audioRef.current !== element) return
        setIsPlaying(false)
        setPositionMs(0)
        element.currentTime = 0
      })
      audio = element
      audioRef.current = element
    }
    if (audio.paused) {
      const element = audio
      if (activeAudio && activeAudio !== element) activeAudio.pause()
      activeAudio = element
      setIsPlaying(true)
      element.play().catch(() => {
        if (audioRef.current === element && element.paused) setIsPlaying(false)
      })
    } else {
      audio.pause()
      setIsPlaying(false)
    }
  }, [url])

  return { isPlaying, positionMs, durationMs, toggle }
}
