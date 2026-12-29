import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Dimensions, Platform, View } from 'react-native'

import { YStack } from '~/components/ui/chrome'
import { notifyViewportChanged, subscribeViewportChanged } from '~/lib/layout/viewport-scroll'

function parseRootMarginPx(rootMargin: string) {
  const match = /^(-?\d+(?:\.\d+)?)px/.exec(rootMargin.trim())
  return match ? Number(match[1]) : 0
}

function nearestScrollRoot(node: HTMLElement): HTMLElement | null {
  let el = node.parentElement
  while (el && el !== document.body) {
    const overflowY = window.getComputedStyle(el).overflowY
    if (
      (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') &&
      el.scrollHeight > el.clientHeight + 1
    ) {
      return el
    }
    el = el.parentElement
  }
  return null
}

function isNearViewport(node: HTMLElement, marginPx: number) {
  const rect = node.getBoundingClientRect()
  const viewHeight = window.innerHeight || document.documentElement.clientHeight || 0
  return rect.bottom >= -marginPx && rect.top <= viewHeight + marginPx
}

type NativeMeasurable = {
  measureInWindow?: (
    callback: (x: number, y: number, width: number, height: number) => void,
  ) => void
}

/**
 * Mount children when the placeholder nears the viewport.
 * Lab audits stay above the fold, so below-fold forms stay off the first load.
 */
export function ViewportMount({
  children,
  fallback = null,
  minHeight,
  rootMargin = '480px',
  forceMount = false,
}: {
  children: ReactNode
  fallback?: ReactNode
  minHeight?: number
  rootMargin?: string
  forceMount?: boolean
}) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const nativeRef = useRef<NativeMeasurable | null>(null)
  // Native home/PDP rails were left blank when measureInWindow never reported.
  // Paint those sections immediately; web still waits until the slot nears view.
  const [ready, setReady] = useState(forceMount || Platform.OS !== 'web')

  useEffect(() => {
    if (forceMount) setReady(true)
  }, [forceMount])

  useEffect(() => {
    if (Platform.OS !== 'web' || ready) return
    const node = hostRef.current
    if (!node) {
      setReady(true)
      return
    }

    const marginPx = parseRootMarginPx(rootMargin)
    const markReady = () => setReady(true)
    if (isNearViewport(node, marginPx)) {
      markReady()
      return
    }

    const scrollRoot = nearestScrollRoot(node)
    const observer =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver(
            (entries) => {
              if (entries.some((entry) => entry.isIntersecting)) markReady()
            },
            { root: scrollRoot, rootMargin },
          )
    observer?.observe(node)

    const onScroll = () => {
      if (isNearViewport(node, marginPx)) markReady()
    }
    scrollRoot?.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)

    return () => {
      observer?.disconnect()
      scrollRoot?.removeEventListener('scroll', onScroll)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [ready, rootMargin])

  useEffect(() => {
    if (Platform.OS === 'web' || ready || forceMount) return

    const marginPx = parseRootMarginPx(rootMargin)
    const check = () => {
      const node = nativeRef.current
      if (!node?.measureInWindow) {
        setReady(true)
        return
      }
      node.measureInWindow((_x, y, _width, height) => {
        const viewHeight = Dimensions.get('window').height
        const boxHeight = Math.max(height, minHeight ?? 0)
        if (y < viewHeight + marginPx && y + boxHeight > -marginPx) {
          setReady(true)
        }
      })
    }

    check()
    const unsubscribe = subscribeViewportChanged(check)
    // If measurement never reports, still reveal content instead of a blank gap.
    const fallbackTimer = setTimeout(() => setReady(true), 1200)
    return () => {
      unsubscribe()
      clearTimeout(fallbackTimer)
    }
  }, [forceMount, minHeight, ready, rootMargin])

  if (ready) return <>{children}</>

  if (Platform.OS === 'web') {
    return (
      <div ref={hostRef} style={{ minHeight, width: '100%' }}>
        {fallback}
      </div>
    )
  }

  return (
    <View
      ref={nativeRef as never}
      onLayout={() => notifyViewportChanged()}
      style={{ minHeight, width: '100%' }}
    >
      <YStack minHeight={minHeight} width="100%">
        {fallback}
      </YStack>
    </View>
  )
}
