import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState, Dimensions, Platform, type View } from 'react-native'

import { useAppBarScroll } from '~/components/navigation/AppBarScrollContext'
import {
  isNearScrollViewport,
  nearestScrollRoot,
  parseRootMarginPx,
  resolveDomNode,
} from '~/lib/layout/scroll-root'
import { subscribeViewportChanged } from '~/lib/layout/viewport-scroll'

type UseInfiniteScrollOptions = {
  enabled?: boolean
  /** Distance before the sentinel enters view that triggers load (px). */
  rootMargin?: string | number
}

type SentinelNode = (View & { measureInWindow?: View['measureInWindow'] }) | HTMLElement | null

/**
 * Fires when the sentinel approaches the viewport.
 * Web: IntersectionObserver on the nearest scroller, plus capture-phase scroll
 * checks so nested Community/Chat panes and document pages both auto-load.
 * Native: AppBarScrollContext scrollY + measureInWindow polling (Tamagui
 * hosts often lack measureInWindow — callers should attach to RN `View`).
 */
export function useInfiniteScroll(
  onLoadMore: () => void,
  { enabled = true, rootMargin = '480px' }: UseInfiniteScrollOptions = {},
) {
  const sentinelRef = useRef<SentinelNode>(null)
  const [webNode, setWebNode] = useState<HTMLElement | null>(null)
  const onLoadMoreRef = useRef(onLoadMore)
  const { subscribe: subscribeScroll } = useAppBarScroll()
  const marginPx = parseRootMarginPx(rootMargin)
  const inFlight = useRef(false)

  useEffect(() => {
    onLoadMoreRef.current = onLoadMore
  }, [onLoadMore])

  const setSentinelRef = useCallback((node: SentinelNode) => {
    sentinelRef.current = node
    if (Platform.OS === 'web') {
      setWebNode(resolveDomNode(node))
    }
  }, [])

  const trigger = useCallback(() => {
    if (!enabled || inFlight.current) return
    inFlight.current = true
    onLoadMoreRef.current()
    // Stay locked until `enabled` flips false (parent sets isLoadingMore) or
    // a short debounce elapses if the parent no-ops.
    setTimeout(() => {
      inFlight.current = false
    }, 180)
  }, [enabled])

  const checkNativeVisibility = useCallback(() => {
    if (!enabled) return
    const node = sentinelRef.current
    if (!node) return

    if (Platform.OS === 'web') {
      const el = resolveDomNode(node) ?? webNode
      if (el) {
        if (isNearScrollViewport(el, marginPx)) trigger()
        return
      }
    }

    const view = node as View & { measureInWindow?: View['measureInWindow'] }
    if (typeof view.measureInWindow !== 'function') return

    view.measureInWindow((_x, y, _w, h) => {
      // Unlaid-out / detached nodes report zeros — do not treat as visible.
      if (!h && !_w) return
      const windowHeight = Dimensions.get('window').height
      if (y <= windowHeight + marginPx && y + (h || 1) >= -marginPx) {
        trigger()
      }
    })
  }, [enabled, marginPx, trigger, webNode])

  // Web IntersectionObserver — bind to the nested scroller when one exists.
  useEffect(() => {
    if (!enabled || Platform.OS !== 'web') return
    if (typeof IntersectionObserver === 'undefined') return

    const node = webNode
    if (!node) return

    const root = nearestScrollRoot(node)
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          trigger()
        }
      },
      {
        root,
        rootMargin: typeof rootMargin === 'number' ? `${rootMargin}px` : rootMargin,
      },
    )

    observer.observe(node)
    const resize =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (isNearScrollViewport(node, marginPx)) trigger()
          })
        : null
    resize?.observe(node)
    if (root) resize?.observe(root)
    return () => {
      observer.disconnect()
      resize?.disconnect()
    }
  }, [enabled, marginPx, rootMargin, trigger, webNode])

  // Native (+ web): scroll ticks + interval so already-visible sentinels keep
  // loading until they leave the viewport / hasMore ends.
  useEffect(() => {
    if (!enabled) return
    checkNativeVisibility()
    let lastCheck = 0
    const onTick = () => {
      const now = Date.now()
      if (now - lastCheck < 80) return
      lastCheck = now
      checkNativeVisibility()
    }
    const unsubscribe = subscribeScroll(onTick)
    const unsubscribeViewport = subscribeViewportChanged(onTick)

    const captureScroll =
      Platform.OS === 'web' && typeof document !== 'undefined'
        ? () => onTick()
        : null
    if (captureScroll) {
      document.addEventListener('scroll', captureScroll, { capture: true, passive: true })
      window.addEventListener('scroll', captureScroll, { passive: true })
      window.addEventListener('resize', captureScroll)
    }

    const id = setInterval(() => {
      if (Platform.OS !== 'web' && AppState.currentState !== 'active') return
      checkNativeVisibility()
    }, 250)
    return () => {
      unsubscribe()
      unsubscribeViewport()
      if (captureScroll) {
        document.removeEventListener('scroll', captureScroll, true)
        window.removeEventListener('scroll', captureScroll)
        window.removeEventListener('resize', captureScroll)
      }
      clearInterval(id)
    }
  }, [enabled, subscribeScroll, checkNativeVisibility])

  useEffect(() => {
    if (!enabled) return
    // Wait two frames so the first layout (short grids, deferred rows) cannot
    // fire a load that then gets stranded when the page grows under the fold.
    let inner = 0
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => checkNativeVisibility())
    })
    return () => {
      cancelAnimationFrame(outer)
      if (inner) cancelAnimationFrame(inner)
    }
  }, [enabled, checkNativeVisibility, webNode])

  return {
    sentinelRef: setSentinelRef,
    supportsAutoLoad: true,
  }
}
