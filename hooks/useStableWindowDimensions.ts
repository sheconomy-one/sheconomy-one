import { useSyncExternalStore } from 'react'
import { Platform, useWindowDimensions } from 'react-native'

/** Matches react-native-web SSR Dimensions (0×0) so the first client paint hydrates cleanly. */
const SSR_WINDOW = {
  width: 0,
  height: 0,
  scale: 1,
  fontScale: 1,
} as const

type WindowDims = {
  width: number
  height: number
  scale: number
  fontScale: number
}

let cached: WindowDims = SSR_WINDOW

function readClientWindow(): WindowDims {
  if (typeof window === 'undefined') return SSR_WINDOW
  const next: WindowDims = {
    width: window.innerWidth,
    height: window.innerHeight,
    scale: window.devicePixelRatio || 1,
    fontScale: 1,
  }
  if (
    cached.width === next.width &&
    cached.height === next.height &&
    cached.scale === next.scale
  ) {
    return cached
  }
  cached = next
  return cached
}

function subscribeWindow(onStoreChange: () => void) {
  if (typeof window === 'undefined') return () => {}
  window.addEventListener('resize', onStoreChange)
  return () => window.removeEventListener('resize', onStoreChange)
}

/**
 * `useWindowDimensions` on web reads the real viewport during the first client
 * render, while SSR always sees `0`. That mismatch triggers React #418 and
 * layout shifts on every route that sizes chrome or grids from window width.
 */
export function useStableWindowDimensions() {
  const native = useWindowDimensions()
  const web = useSyncExternalStore(subscribeWindow, readClientWindow, () => SSR_WINDOW)
  if (Platform.OS === 'web') return web
  return native
}
