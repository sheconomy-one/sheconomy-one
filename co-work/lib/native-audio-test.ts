import type { NativeAudioTest } from '~/co-work/lib/audio-test-shared'

export function createNativeAudioTest(): NativeAudioTest {
  return { startChime: () => {}, startMic: () => {}, stop: () => {} }
}
