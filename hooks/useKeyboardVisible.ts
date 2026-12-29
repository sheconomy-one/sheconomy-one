import { useContext, useSyncExternalStore } from 'react'
import { Dimensions, Keyboard, Platform, type KeyboardEvent } from 'react-native'
import { SafeAreaInsetsContext } from 'react-native-safe-area-context'

let keyboardHeight = 0
let keyboardVisible = false
const listeners = new Set<() => void>()
let listening = false

function setKeyboard(height: number, visible: boolean) {
  if (height === keyboardHeight && visible === keyboardVisible) return
  keyboardHeight = height
  keyboardVisible = visible
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    document.documentElement.style.setProperty('--app-keyboard-inset', `${height}px`)
  }
  for (const listener of listeners) listener()
}

function isEditable(element: Element | null): boolean {
  if (!element) return false
  const tag = element.tagName
  if (tag === 'TEXTAREA' || (element as HTMLElement).isContentEditable) return true
  if (tag !== 'INPUT') return false
  const type = (element as HTMLInputElement).type
  return !['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'file', 'color'].includes(type)
}

/**
 * Height of the web layout viewport. iOS Safari shrinks `innerHeight` and the
 * visual viewport when the keyboard opens, but `clientHeight` stays put.
 */
export function getWebLayoutHeight(): number {
  if (typeof window === 'undefined' || typeof document === 'undefined') return 0
  return document.documentElement?.clientHeight || window.innerHeight
}

/**
 * Mobile browsers either shrink the layout viewport (Android with
 * `interactive-widget=resizes-content`) or only the visual viewport (iOS Safari).
 */
function listenWebKeyboard() {
  if (typeof window === 'undefined' || !window.visualViewport) return
  const viewport = window.visualViewport
  // iOS Safari auto-zooms into fields under 16px. maximum-scale=1 stops that
  // while still allowing pinch-to-zoom on iOS.
  const iOS =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const meta = document.querySelector('meta[name="viewport"]')
  if (iOS && meta) {
    meta.setAttribute('content', (meta.getAttribute('content') ?? '').replace('maximum-scale=5', 'maximum-scale=1'))
  }
  let baseWidth = window.innerWidth
  let baseHeight = getWebLayoutHeight()

  const update = () => {
    const touch = iOS || window.matchMedia?.('(pointer: coarse)').matches
    const focused = isEditable(document.activeElement)
    const layoutHeight = getWebLayoutHeight()
    if (window.innerWidth !== baseWidth) {
      baseWidth = window.innerWidth
      baseHeight = layoutHeight
    }
    if (!focused || layoutHeight > baseHeight) baseHeight = layoutHeight
    if (!touch || !focused || Math.abs(viewport.scale - 1) > 0.01) {
      setKeyboard(0, false)
      return
    }
    const overlay = Math.round(layoutHeight - viewport.height)
    const resized = baseHeight - layoutHeight
    if (overlay > 120) setKeyboard(overlay, true)
    else if (resized > 120) setKeyboard(0, true)
    else setKeyboard(0, false)
  }

  viewport.addEventListener('resize', update)
  viewport.addEventListener('scroll', update)
  window.addEventListener('resize', update)
  document.addEventListener('focusin', update)
  document.addEventListener('focusout', () => setTimeout(update, 0))
}

/**
 * The shortest software keyboards are well over 150pt. A shorter strip is the
 * iPad/iPhone hardware-keyboard accessory bar: keep content clear of it, but
 * leave the rest of the layout (tabs, headers) alone. A floating or split iPad
 * keyboard doesn't occupy a bottom inset at all.
 */
export function resolveNativeKeyboard(
  frame: { height?: number; width?: number; screenY?: number } | null | undefined,
  os: string,
  screenWidth: number,
): { height: number; visible: boolean } {
  const height = Math.max(0, Math.round(frame?.height ?? 0))
  if (height <= 0) return { height: 0, visible: false }
  if (os === 'ios') {
    if (frame?.width && screenWidth && frame.width < screenWidth - 40) return { height: 0, visible: false }
    return { height, visible: height >= 140 }
  }
  return { height, visible: true }
}

function subscribe(listener: () => void) {
  if (!listening) {
    listening = true
    if (Platform.OS === 'web') {
      listenWebKeyboard()
    } else {
      const handleShow = (event: KeyboardEvent) => {
        const next = resolveNativeKeyboard(event?.endCoordinates, Platform.OS, Dimensions.get('window').width)
        if (next.height > 0) setKeyboard(next.height, next.visible)
        else if (Platform.OS === 'ios') setKeyboard(0, false)
      }
      const handleHide = () => setKeyboard(0, false)
      if (Platform.OS === 'ios') {
        Keyboard.addListener('keyboardWillShow', handleShow)
        Keyboard.addListener('keyboardWillHide', handleHide)
      }
      Keyboard.addListener('keyboardDidShow', handleShow)
      Keyboard.addListener('keyboardDidHide', handleHide)
      const current = resolveNativeKeyboard(Keyboard.metrics?.(), Platform.OS, Dimensions.get('window').width)
      if (current.height > 0) {
        keyboardHeight = current.height
        keyboardVisible = current.visible
      }
    }
  }
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

const getHeight = () => keyboardHeight
const getVisible = () => keyboardVisible
const getServerHeight = () => 0
const getServerVisible = () => false

/**
 * True while the software keyboard is on screen.
 *
 * Bottom-docked bars need the safe-area inset to clear the navigation bar or
 * home indicator, but the keyboard already covers that strip when it is open,
 * so the inset has to be dropped for as long as it is showing.
 */
export function useKeyboardVisible() {
  return useSyncExternalStore(subscribe, getVisible, getServerVisible)
}

/**
 * Distance from the bottom of the screen to the top of the software keyboard.
 * 0 when the keyboard is closed or the browser already resized the viewport.
 *
 * Neither iOS nor edge-to-edge Android resizes the window, so content must be
 * lifted by this amount. Android 11+ reports the keyboard height without the
 * navigation bar underneath it, which has to be added back.
 */
export function useKeyboardBottomInset() {
  const height = useSyncExternalStore(subscribe, getHeight, getServerHeight)
  const insets = useContext(SafeAreaInsetsContext)
  if (height <= 0) return 0
  if (Platform.OS === 'android' && Number(Platform.Version) >= 30) {
    return height + Math.round(insets?.bottom ?? 0)
  }
  return height
}

/** Native software keyboard inset across iOS and Android. */
export function useComposerKeyboardInset() {
  return useKeyboardBottomInset()
}
