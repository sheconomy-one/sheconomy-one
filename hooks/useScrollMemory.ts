import { useEffect, useRef, type RefObject } from 'react'
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native'

import { recallScroll, rememberScroll } from '~/lib/navigation/scroll-memory'

type ScrollNode = {
  scrollTo?: (opts: { y: number; animated?: boolean }) => void
  getScrollableNode?: () => unknown
}

function scrollMetrics(node: ScrollNode | null): { y: number; max: number } | null {
  if (!node) return null
  const raw = node.getScrollableNode?.() ?? node
  const el = raw as { scrollTop?: number; scrollHeight?: number; clientHeight?: number }
  if (typeof el.scrollHeight !== 'number' || typeof el.clientHeight !== 'number') return null
  const max = Math.max(0, el.scrollHeight - el.clientHeight)
  const y = typeof el.scrollTop === 'number' ? el.scrollTop : 0
  return { y, max }
}

function clampScrollY(node: ScrollNode | null, y: number): number {
  const metrics = scrollMetrics(node)
  if (!metrics) return Math.max(0, y)
  return Math.min(Math.max(0, y), metrics.max)
}

/** Keep a remounted screen on the same offset instead of jumping to the top. */
export function useScrollMemory(
  pathname: string,
  scrollRef: RefObject<ScrollNode | null>,
  enabled = true,
) {
  const restoringRef = useRef(enabled && recallScroll(pathname) > 0)
  const lastYRef = useRef(0)
  const targetRef = useRef(0)

  useEffect(() => {
    if (!enabled) return
    const target = recallScroll(pathname)
    targetRef.current = target
    if (target <= 0) {
      restoringRef.current = false
      return
    }

    restoringRef.current = true
    let cancelled = false
    let attempts = 0
    const restore = () => {
      if (cancelled || !restoringRef.current) return
      attempts += 1
      // Never restore past the current content height — a capped remount with a
      // stale large offset used to paint a blank scroller.
      const metrics = scrollMetrics(scrollRef.current)
      const y = clampScrollY(scrollRef.current, target)
      scrollRef.current?.scrollTo?.({ y, animated: false })
      const landed = metrics ? scrollMetrics(scrollRef.current)?.y ?? y : lastYRef.current
      lastYRef.current = landed
      const contentReady =
        !metrics || metrics.max + 8 >= target || attempts >= 20
      // Stop once the feed is tall enough and we landed on the saved offset.
      // A later user fling must not keep getting yanked back to this target.
      if (contentReady && Math.abs(landed - y) <= 8 && (metrics ? metrics.max >= 0 : landed > 0 || target <= 0)) {
        restoringRef.current = false
        rememberScroll(pathname, landed)
        return
      }
      if (attempts >= 45) {
        restoringRef.current = false
        rememberScroll(pathname, clampScrollY(scrollRef.current, lastYRef.current || y))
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
    const y = event.nativeEvent.contentOffset.y
    lastYRef.current = y
    if (restoringRef.current) {
      const target = targetRef.current
      if (Math.abs(y - target) <= 8) {
        restoringRef.current = false
        rememberScroll(pathname, y)
        return
      }
      // User moved away from the restore target — keep their offset.
      if (attemptsMoved(y, target)) {
        restoringRef.current = false
        rememberScroll(pathname, y)
      }
      return
    }
    rememberScroll(pathname, y)
  }
}

function attemptsMoved(y: number, target: number): boolean {
  return Math.abs(y - target) > 24
}
