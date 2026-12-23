import { hasSpeechRecognition, isNativeRuntime, isWebRuntime } from '~/lib/platform/capabilities'

/** Tiny capability check that does not load the speech session graph. */
export function isContinuousDictationAvailable() {
  if (isWebRuntime()) return hasSpeechRecognition()
  if (isNativeRuntime()) return true
  return false
}
