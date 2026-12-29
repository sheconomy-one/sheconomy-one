import { isCallAudioOwned } from '~/lib/media/call-audio-owner'
import { Platform } from 'react-native'

import { isNativeRuntime } from '~/lib/platform/capabilities'
import type { RecordedAudio } from '~/lib/media/audio-recorder'

export type { RecordedAudio }

let recorder: {
  prepareToRecordAsync: () => Promise<void>
  record: () => void
  stop: () => Promise<void>
  release?: () => void
  getStatus?: () => { metering?: number }
  uri: string | null
} | null = null
let startedAt = 0

async function loadModules() {
  const [expoAudio, audioModule] = await Promise.all([
    import('expo-audio'),
    import('expo-audio/build/AudioModule'),
  ])
  return {
    RecordingPresets: expoAudio.RecordingPresets,
    requestRecordingPermissionsAsync: expoAudio.requestRecordingPermissionsAsync,
    setAudioModeAsync: expoAudio.setAudioModeAsync,
    AudioRecorder: audioModule.default.AudioRecorder,
  }
}

/** Leave record mode so playback returns to the loudspeaker instead of the earpiece. */
async function restorePlaybackMode() {
  if (isCallAudioOwned()) return
  try {
    const { setAudioModeAsync } = await loadModules()
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true })
  } catch {
    // Audio session may already be owned by another feature.
  }
}

function releaseRecorder(current: NonNullable<typeof recorder>) {
  try {
    current.release?.()
  } catch {
    // Already released.
  }
}

export function isRecordingSupported(): boolean {
  return isNativeRuntime()
}

export async function startRecording(options?: { metering?: boolean }): Promise<void> {
  if (recorder) await cancelRecording()
  const { AudioRecorder, RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync } =
    await loadModules()
  const permission = await requestRecordingPermissionsAsync()
  if (!permission.granted) {
    throw new Error('Microphone permission is required to record.')
  }
  if (!isCallAudioOwned()) await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true })
  // The native constructor expects the platform-specific format flattened in.
  const { ios, android, web: _web, ...common } = RecordingPresets.HIGH_QUALITY
  const recorderOptions = {
    ...common,
    isMeteringEnabled: !!options?.metering,
    ...(Platform.OS === 'ios' ? ios : android),
  }
  const next = new AudioRecorder(recorderOptions)
  try {
    await next.prepareToRecordAsync()
    next.record()
  } catch (error) {
    releaseRecorder(next)
    await restorePlaybackMode()
    throw error
  }
  recorder = next
  startedAt = Date.now()
}

export async function stopRecording(): Promise<RecordedAudio | null> {
  const current = recorder
  if (!current) return null
  recorder = null
  const durationMs = Date.now() - startedAt
  let uri: string | null = null
  try {
    await current.stop()
    uri = current.uri
  } finally {
    releaseRecorder(current)
    await restorePlaybackMode()
  }
  if (!uri) return null
  return {
    uri,
    mimeType: 'audio/m4a',
    durationMs,
    fileName: `voice-${Date.now()}.m4a`,
  }
}

export async function cancelRecording(): Promise<void> {
  const current = recorder
  recorder = null
  if (current) {
    try {
      await current.stop()
    } catch {
      // ignore
    }
    releaseRecorder(current)
    await restorePlaybackMode()
  }
}

/** Current input level from 0 to 1 when recording with metering. */
export function getRecordingLevel(): number {
  try {
    const db = recorder?.getStatus?.().metering
    if (typeof db !== 'number' || !Number.isFinite(db)) return 0
    return Math.min(1, Math.max(0, (db + 55) / 55))
  } catch {
    return 0
  }
}
