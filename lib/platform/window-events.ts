/**
 * React Native defines `window` but not the DOM event APIs. Calling
 * `window.addEventListener` on iOS/Android throws "undefined is not a function".
 */
export function canUseWindowEventListeners(): boolean {
  return typeof window !== 'undefined' && typeof window.addEventListener === 'function'
}
