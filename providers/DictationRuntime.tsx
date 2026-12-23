import { useEffect, useRef } from 'react'

import { useContinuousDictation } from '~/hooks/useContinuousDictation'

export type DictationSpeechApi = ReturnType<typeof useContinuousDictation>

type DictationRuntimeProps = {
  locale: string
  pendingStart: boolean
  onPartial: (text: string) => void
  onFinal: (text: string) => void
  onSpeech: (speech: DictationSpeechApi) => void
  onPendingStartHandled: () => void
}

/** Loads the speech session only after a field or mic arms dictation. */
export function DictationRuntime({
  locale,
  pendingStart,
  onPartial,
  onFinal,
  onSpeech,
  onPendingStartHandled,
}: DictationRuntimeProps) {
  const speech = useContinuousDictation({
    locale,
    onPartial,
    onFinal,
  })
  const speechRef = useRef(speech)
  speechRef.current = speech

  useEffect(() => {
    onSpeech(speechRef.current)
  }, [
    onSpeech,
    speech.supported,
    speech.listening,
    speech.error,
    speech.start,
    speech.stop,
    speech.toggle,
    speech.clearError,
  ])

  useEffect(() => {
    if (!pendingStart) return
    onPendingStartHandled()
    void speechRef.current.start()
  }, [onPendingStartHandled, pendingStart])

  return null
}
