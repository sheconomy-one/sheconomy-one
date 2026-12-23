import { useSyncExternalStore } from 'react'
import { Platform, useWindowDimensions } from 'react-native'

/**
 * Mobile-sized SSR snapshot. Width 0 made every route lay out against a missing
 * viewport, then jump after hydration (CLS). Keep the first client paint on this
 * snapshot so hydration stays aligned; real dimensions apply after subscribe.
 */
const SSR_WINDOW = {
  width: 412,
  height: 823,
  scale: 1,
  fontScale: 1,
} as const

let clientLive = false

type WindowDims = {
  width: number
  height: number
  scale: number
  fontScale: number
}

let cached: WindowDims = SSR_WINDOW

function readClientWindow(): WindowDims {
  if (typeof window === 'undefined' || !clientLive) return SSR_WINDOW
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
  if (Platform.OS !== 'web' || typeof window === 'undefined') return () => {}
  clientLive = true
  onStoreChange()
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
