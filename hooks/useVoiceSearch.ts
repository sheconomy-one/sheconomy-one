import { useCallback, useEffect, useRef, useState } from 'react'

import type { NativeSpeechSession } from '~/co-work/lib/native-speech-recognition'
import { hasSpeechRecognition, isNativeRuntime, isWebRuntime } from '~/lib/platform/capabilities'

async function loadNativeSpeech() {
  return import('~/co-work/lib/native-speech-recognition')
}

type SpeechRecognitionInstance = SpeechRecognition & {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  onresult: ((event: SpeechRecognitionEvent) => void) | null
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort?: () => void
}

export type UseVoiceSearchOptions = {
  /** Called with interim transcript while listening. */
  onPartial?: (text: string) => void
  /** Called once with the final phrase (then listening stops). */
  onFinal?: (text: string) => void
  locale?: string
}

function createWebSpeechRecognition(): SpeechRecognitionInstance | null {
  if (typeof window === 'undefined') return null
  const ctor = window.SpeechRecognition ?? window.webkitSpeechRecognition
  if (!ctor) return null
  return new ctor() as SpeechRecognitionInstance
}

export function isVoiceSearchAvailable() {
  if (isWebRuntime()) return hasSpeechRecognition()
  if (isNativeRuntime()) return true
  return false
}

/**
 * One-shot speech-to-text for the omnibox (not continuous captions).
 */
export function useVoiceSearch(options: UseVoiceSearchOptions = {}) {
  const { onPartial, onFinal, locale = 'en-IN' } = options
  const [listening, setListening] = useState(false)
  // Web SpeechRecognition exists only in the browser. Reading it during the
  // first client render paints a mic the SSR HTML never had (React #418).
  const [supported, setSupported] = useState(() =>
    isNativeRuntime() ? isVoiceSearchAvailable() : false,
  )
  const [error, setError] = useState<string | null>(null)

  const webRef = useRef<SpeechRecognitionInstance | null>(null)
  const nativeRef = useRef<NativeSpeechSession | null>(null)
  const endTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const onPartialRef = useRef(onPartial)
  const onFinalRef = useRef(onFinal)
  onPartialRef.current = onPartial
  onFinalRef.current = onFinal

  // Native support is assumed; probing with a session would prompt for the mic at launch.
  useEffect(() => {
    if (!isNativeRuntime()) setSupported(isVoiceSearchAvailable())
  }, [])

  const stop = useCallback(async () => {
    if (endTimerRef.current) {
      clearTimeout(endTimerRef.current)
      endTimerRef.current = null
    }
    const web = webRef.current
    if (web) {
      webRef.current = null
      web.onresult = null
      web.onerror = null
      web.onend = null
      try {
        web.stop()
      } catch {
        // ignore
      }
    }
    const native = nativeRef.current
    if (native) {
      try {
        await native.stop()
        if (nativeRef.current === native) nativeRef.current = null
        await native.destroy()
      } catch {
        // ignore
      }
    }
    setListening(false)
  }, [])

  useEffect(() => {
    return () => {
      void stop()
    }
  }, [stop])

  const start = useCallback(async () => {
    setError(null)
    await stop()

    if (isWebRuntime()) {
      const recognition = createWebSpeechRecognition()
      if (!recognition) {
        setSupported(false)
        setError('Voice search is not supported in this browser.')
        return
      }

      recognition.lang = locale
      recognition.continuous = false
      recognition.interimResults = true
      recognition.maxAlternatives = 1

      recognition.onresult = (event) => {
        let interim = ''
        let finalText = ''
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i]
          const transcript = result?.[0]?.transcript?.trim() ?? ''
          if (!transcript) continue
          if (result.isFinal) finalText = transcript
          else interim = transcript
        }
        if (interim) onPartialRef.current?.(interim)
        if (finalText) {
          onPartialRef.current?.(finalText)
          onFinalRef.current?.(finalText)
          void stop()
        }
      }

      recognition.onerror = (event) => {
        const code = event.error || ''
        if (code === 'aborted' || code === 'no-speech') {
          setListening(false)
          return
        }
        if (code === 'not-allowed') {
          setError('Microphone access is required for voice search.')
        } else {
          setError('Could not hear that. Try again.')
        }
        setListening(false)
      }

      recognition.onend = () => {
        setListening(false)
        webRef.current = null
      }

      webRef.current = recognition
      try {
        recognition.start()
        setListening(true)
      } catch {
        setError('Could not start voice search.')
        setListening(false)
      }
      return
    }

    if (!isNativeRuntime()) {
      setSupported(false)
      return
    }

    const { createNativeSpeechSession } = await loadNativeSpeech()
    let heard = ''
    let settled = false
    let session: NativeSpeechSession | null = null
    const stale = () => settled || (session != null && nativeRef.current !== session)
    const finish = (text: string) => {
      if (stale()) return
      settled = true
      const phrase = text.trim()
      if (phrase) {
        onPartialRef.current?.(phrase)
        onFinalRef.current?.(phrase)
      }
      void stop()
    }
    session = await createNativeSpeechSession(
      {
        onPartial: (text) => {
          if (stale()) return
          heard = text
          if (endTimerRef.current) clearTimeout(endTimerRef.current)
          endTimerRef.current = setTimeout(() => {
            endTimerRef.current = null
            finish(heard)
          }, 3_000)
          onPartialRef.current?.(text)
        },
        onFinal: (text) => finish(text),
        onError: (message) => {
          if (stale()) return
          settled = true
          setError(
            /microphone|permission|authorized/i.test(message)
              ? 'Microphone access is required for voice search.'
              : 'Could not hear that. Try again.',
          )
          void stop()
        },
        // The native session restarts itself after every pass. Voice search is
        // one-shot, so give the final phrase a moment and then release the mic.
        onEnd: () => {
          if (stale()) return
          if (endTimerRef.current) clearTimeout(endTimerRef.current)
          endTimerRef.current = setTimeout(() => {
            endTimerRef.current = null
            finish(heard)
          }, heard ? 1600 : 400)
        },
      },
      { dictation: true },
    )

    if (!session) {
      setError('Microphone access is required for voice search.')
      return
    }

    nativeRef.current = session
    try {
      await session.start(locale)
      if (!settled) {
        setListening(true)
        // Silence is reported as a retryable error on iOS, so cap the wait.
        if (!endTimerRef.current) {
          endTimerRef.current = setTimeout(() => {
            endTimerRef.current = null
            finish(heard)
          }, 10_000)
        }
      } else if (nativeRef.current === session) await stop()
    } catch {
      setError('Could not start voice search.')
      setListening(false)
      await session.destroy()
      nativeRef.current = null
    }
  }, [locale, stop])

  const toggle = useCallback(async () => {
    if (listening) await stop()
    else await start()
  }, [listening, start, stop])

  const clearError = useCallback(() => setError(null), [])

  return {
    supported,
    listening,
    error,
    start,
    stop,
    toggle,
    clearError,
  }
}
