import { useEffect, useRef } from 'react'
import { BackHandler, Platform } from 'react-native'

type OverlayEntry = { dismiss: () => void }

/** Open overlays in the order they were opened; the last one is on top. */
const stack: OverlayEntry[] = []
let detach: (() => void) | null = null

let lastClosedAt = 0

/** True while any dismissible overlay is open. */
export function hasOpenOverlay(): boolean {
  return stack.length > 0
}

/**
 * Android hands focus to the first text field on screen when a focused field
 * inside an overlay unmounts. Fields that open UI on focus can ignore that.
 */
export function isOverlayFocusHandoff(): boolean {
  return Platform.OS === 'android' && (stack.length > 0 || Date.now() - lastClosedAt < 1000)
}

/**
 * Run `onFocus` only for a deliberate focus. Wrap the field in a view with
 * `onTouchStart` and attach `ref` and `onFocus` to the input.
 */
export function useGuardedFocus<T extends { blur: () => void }>(onFocus: () => void) {
  const ref = useRef<T>(null)
  const touchedAt = useRef(0)
  const onFocusRef = useRef(onFocus)
  onFocusRef.current = onFocus
  const touchedRecently = () => Date.now() - touchedAt.current <= 1000

  return {
    ref,
    onTouchStart: () => {
      touchedAt.current = Date.now()
    },
    onFocus: () => {
      if (!isOverlayFocusHandoff() || touchedRecently()) {
        onFocusRef.current()
        return
      }
      // Android may deliver focus before the touch that caused it.
      setTimeout(() => {
        if (touchedRecently()) onFocusRef.current()
        else ref.current?.blur()
      }, 50)
    },
  }
}

function dismissTop(): boolean {
  const top = stack[stack.length - 1]
  if (!top) return false
  top.dismiss()
  return true
}

function attach() {
  if (Platform.OS === 'android') {
    const subscription = BackHandler.addEventListener('hardwareBackPress', dismissTop)
    return () => subscription.remove()
  }
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing || event.defaultPrevented) return
      // The live camera overlay sits above every sheet and handles its own Escape.
      if (document.querySelector('[data-camera-overlay]')) return
      if (dismissTop()) {
        event.preventDefault()
        event.stopImmediatePropagation()
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }
  return () => {}
}

/**
 * Close the top-most open overlay with the Android hardware Back button or the
 * Escape key on web. Without this, Back pops the screen hidden underneath (or
 * exits the app) while the sheet stays on screen.
 */
export function useOverlayDismiss(open: boolean, onDismiss: () => void) {
  const dismissRef = useRef(onDismiss)
  dismissRef.current = onDismiss

  useEffect(() => {
    if (!open || Platform.OS === 'ios') return
    const entry: OverlayEntry = { dismiss: () => dismissRef.current() }
    stack.push(entry)
    // Re-register so this handler runs before screen-level Back handlers.
    detach?.()
    detach = attach()
    return () => {
      const index = stack.indexOf(entry)
      if (index !== -1) stack.splice(index, 1)
      lastClosedAt = Date.now()
      if (stack.length === 0) {
        detach?.()
        detach = null
      }
    }
  }, [open])
}

/** Declarative form of `useOverlayDismiss` for overlays rendered conditionally. */
export function OverlayDismiss({ onDismiss }: { onDismiss: () => void }) {
  useOverlayDismiss(true, onDismiss)
  return null
}
