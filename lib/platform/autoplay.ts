import { AccessibilityInfo, AppState, Platform } from 'react-native'

import { hasOpenOverlay } from '~/hooks/useOverlayDismiss'

let reduceMotion = false
let watching = false

function watchReduceMotion() {
  if (watching || Platform.OS === 'web') return
  watching = true
  void AccessibilityInfo.isReduceMotionEnabled?.()
    .then((enabled) => {
      reduceMotion = enabled
    })
    .catch(() => {})
  AccessibilityInfo.addEventListener?.('reduceMotionChanged', (enabled) => {
    reduceMotion = enabled
  })
}

watchReduceMotion()

/** Whether a decorative carousel or ticker should advance right now. */
export function canAutoplay() {
  if (Platform.OS === 'web') {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return false
    return !(
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
  }
  return !reduceMotion && AppState.currentState === 'active' && !hasOpenOverlay()
}
