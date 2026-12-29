import { useEffect, useRef, type RefObject } from 'react'
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native'

import { recallScroll, rememberScroll } from '~/lib/navigation/scroll-memory'

type ScrollNode = {
  scrollTo?: (opts: { y: number; animated?: boolean }) => void
}

/** Keep a remounted screen on the same offset instead of jumping to the top. */
export function useScrollMemory(
  pathname: string,
  scrollRef: RefObject<ScrollNode | null>,
  enabled = true,
) {
  const restoringRef = useRef(enabled && recallScroll(pathname) > 0)
  const lastYRef = useRef(0)

  useEffect(() => {
    if (!enabled) return
    const target = recallScroll(pathname)
    if (target <= 0) {
      restoringRef.current = false
      return
    }

    restoringRef.current = true
    let cancelled = false
    let attempts = 0
    const restore = () => {
      if (cancelled) return
      attempts += 1
      scrollRef.current?.scrollTo?.({ y: target, animated: false })
      if (attempts >= 45) {
        restoringRef.current = false
        return
      }
      requestAnimationFrame(restore)
    }
    const frame = requestAnimationFrame(restore)
    return () => {
      cancelled = true
      restoringRef.current = false
      cancelAnimationFrame(frame)
      if (lastYRef.current > 0) rememberScroll(pathname, lastYRef.current)
    }
  }, [enabled, pathname, scrollRef])

  return (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    lastYRef.current = event.nativeEvent.contentOffset.y
    if (restoringRef.current) return
    rememberScroll(pathname, event.nativeEvent.contentOffset.y)
  }
}
