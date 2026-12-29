import {
  cancelRecording,
  getRecordingLevel,
  startRecording,
  stopRecording,
} from '~/lib/media/audio-recorder'
import { isCallAudioOwned } from '~/lib/media/call-audio-owner'
import { buildChimeWav, type NativeAudioTest } from '~/co-work/lib/audio-test-shared'

const LISTEN_MS = 3000

type Player = {
  play: () => void
  pause: () => void
  remove: () => void
  loop: boolean
  duration: number
  currentTime: number
}

let chimeUri: Promise<string> | null = null

function ensureChimeFile() {
  chimeUri ??= (async () => {
    const FileSystem = await import('expo-file-system/legacy')
    const uri = `${FileSystem.cacheDirectory}sheconomy-audio-test-chime.wav`
    const bytes = buildChimeWav()
    let binary = ''
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + 0x8000)))
    }
    await FileSystem.writeAsStringAsync(uri, btoa(binary), {
      encoding: FileSystem.EncodingType.Base64,
    })
    return uri
  })().catch((error) => {
    chimeUri = null
    throw error
  })
  return chimeUri
}

async function deleteFile(uri: string) {
  try {
    const FileSystem = await import('expo-file-system/legacy')
    await FileSystem.deleteAsync(uri, { idempotent: true })
  } catch {
    // Cache is cleaned up by the OS.
  }
}

export function createNativeAudioTest(): NativeAudioTest {
  let run = 0
  let player: Player | null = null
  let timer: ReturnType<typeof setInterval> | null = null
  let recording = false
  let recordingUri: string | null = null

  const clearTimer = () => {
    if (timer) clearInterval(timer)
    timer = null
  }

  function stop() {
    run += 1
    clearTimer()
    if (player) {
      try {
        player.pause()
        player.remove()
      } catch {
        // Already released.
      }
      player = null
    }
    if (recording) {
      recording = false
      void cancelRecording()
    }
    if (recordingUri) {
      void deleteFile(recordingUri)
      recordingUri = null
    }
  }

  async function play(uri: string, current: number, loop: boolean) {
    const { createAudioPlayer, setAudioModeAsync } = await import('expo-audio')
    if (current !== run) return null
    const inCall = isCallAudioOwned()
    if (!inCall) {
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(
        () => undefined,
      )
      if (current !== run) return null
    }
    player = createAudioPlayer({ uri }, { keepAudioSessionActive: inCall }) as unknown as Player
    player.loop = loop
    player.play()
    return player
  }

  return {
    stop,
    startChime() {
      stop()
      const current = run
      void ensureChimeFile()
        .then((uri) => play(uri, current, true))
        .catch(() => undefined)
    },
    startMic({ onLevel, onPlayback, onDone, onError }) {
      stop()
      const current = run
      void (async () => {
        try {
          await startRecording({ metering: true })
          if (current !== run) {
            await cancelRecording()
            return
          }
          recording = true
          const startedAt = Date.now()
          timer = setInterval(() => {
            onLevel(getRecordingLevel())
            if (Date.now() - startedAt < LISTEN_MS) return
            clearTimer()
            recording = false
            void (async () => {
              try {
                const clip = await stopRecording()
                if (current !== run) {
                  if (clip) void deleteFile(clip.uri)
                  return
                }
                if (!clip) throw new Error('No clip')
                recordingUri = clip.uri
                onLevel(0)
                const active = await play(clip.uri, current, false)
                if (!active) return
                onPlayback()
                const playbackAt = Date.now()
                timer = setInterval(() => {
                  const finished = active.duration > 0 && active.currentTime >= active.duration - 0.05
                  if (!finished && Date.now() - playbackAt < clip.durationMs + 2000) return
                  stop()
                  onDone()
                }, 100)
              } catch {
                if (current === run) {
                  stop()
                  onError('Could not replay your microphone. Please try again.')
                }
              }
            })()
          }, 80)
        } catch (error) {
          if (current !== run) return
          stop()
          onError(
            error instanceof Error && /permission/i.test(error.message)
              ? 'Allow microphone access in Settings to test your microphone.'
              : 'Could not start your microphone. Please try again.',
          )
        }
      })()
    },
  }
}
