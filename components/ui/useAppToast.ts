import { useMemo, useRef } from 'react'
import { useToastController } from '@tamagui/toast'

import { resolveToastText } from '~/lib/ux/toast-text'

export type ToastTone = 'default' | 'success' | 'warning' | 'danger' | 'info'

/**
 * `const toast = useAppToast(); toast.show('Saved', { tone: 'success' })`
 *
 * Kept out of `Toast.tsx` so first-paint screens can fire toasts without
 * downloading the Tamagui toast viewport UI.
 */
export function useAppToast() {
  const controller = useToastController()
  const controllerRef = useRef(controller)
  controllerRef.current = controller

  return useMemo(
    () => ({
      show: (
        title: string,
        opts?: {
          message?: string
          tone?: ToastTone | 'error'
          duration?: number
          onPress?: () => void
          actionLabel?: string
          onAction?: () => void
          /** Auth and other critical flows must surface failures in production. */
          force?: boolean
        },
      ) => {
        const tone: ToastTone = opts?.tone === 'error' ? 'danger' : (opts?.tone ?? 'default')
        const text = resolveToastText(title, opts?.message)
        if (!text) return

        controllerRef.current.show(text.title, {
          message: text.message,
          tone,
          duration: opts?.duration,
          onPress: opts?.onPress,
          actionLabel: opts?.actionLabel,
          onAction: opts?.onAction,
        })
      },
      hide: (...args: Parameters<typeof controller.hide>) =>
        controllerRef.current.hide(...args),
    }),
    [],
  )
}
