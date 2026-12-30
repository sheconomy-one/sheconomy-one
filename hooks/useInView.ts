import { useCallback, useEffect, useState } from 'react'
import { AppState, Dimensions, Platform } from 'react-native'
import type { View } from 'react-native'

type UseInViewOptions = {
  /** Fraction of the element that must be visible (0–1). Default 0.55. */
  threshold?: number
  /** Disable observation (keeps previous value). */
  enabled?: boolean
}

function resolveWebElement(node: View | Element | null): Element | null {
  if (!node) return null
  if (typeof Element !== 'undefined' && node instanceof Element) return node
  const maybe = node as unknown as { getBoundingClientRect?: unknown }
  return typeof maybe.getBoundingClientRect === 'function' ? (node as unknown as Element) : null
}

function webVisibleRatio(el: Element): number {
  const rect = el.getBoundingClientRect()
  if (!rect.width || !rect.height) return 0
  const vw = window.innerWidth
  const vh = window.innerHeight
  const visibleW = Math.max(0, Math.min(rect.right, vw) - Math.max(rect.left, 0))
  const visibleH = Math.max(0, Math.min(rect.bottom, vh) - Math.max(rect.top, 0))
  return (visibleW * visibleH) / (rect.width * rect.height)
}

/**
 * Reports when a view is sufficiently visible in the viewport.
 * Web: geometry measure + IntersectionObserver / ResizeObserver (layout-safe).
 * Native: measureInWindow polling (ScrollView / rails safe).
 */
export function useInView({ threshold = 0.55, enabled = true }: UseInViewOptions = {}) {
  const [node, setNode] = useState<View | Element | null>(null)
  const [inView, setInView] = useState(false)

  const ref = useCallback((next: View | Element | null) => {
    setNode(next)
  }, [])

  useEffect(() => {
    if (!enabled || !node) {
      setInView(false)
      return
    }

    if (Platform.OS === 'web') {
      const el = resolveWebElement(node)
      if (!el || typeof window === 'undefined') return

      const measure = () => {
        setInView(webVisibleRatio(el) >= threshold)
      }

      measure()
      const raf = window.requestAnimationFrame(measure)
      const observer =
        typeof IntersectionObserver === 'undefined'
          ? null
          : new IntersectionObserver(() => measure(), {
              threshold: [0, 0.25, 0.4, 0.5, 0.55, 0.75, 1],
            })
      observer?.observe(el)
      const resizeObserver =
        typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => measure())
      resizeObserver?.observe(el)
      return () => {
        window.cancelAnimationFrame(raf)
        observer?.disconnect()
        resizeObserver?.disconnect()
      }
    }

    let cancelled = false
    const tick = () => {
      const view = node as View
      if (!view || typeof view.measureInWindow !== 'function') return
      if (AppState.currentState === 'background') return
      view.measureInWindow((x, y, width, height) => {
        if (cancelled) return
        if (!width || !height) {
          setInView(false)
          return
        }
        const { width: vw, height: vh } = Dimensions.get('window')
        const visibleW = Math.max(0, Math.min(x + width, vw) - Math.max(x, 0))
        const visibleH = Math.max(0, Math.min(y + height, vh) - Math.max(y, 0))
        const ratio = (visibleW * visibleH) / (width * height)
        setInView(ratio >= threshold)
      })
    }

    tick()
    const id = setInterval(tick, 220)
    return () => {
      cancelled = true
      clearInterval(id)
    }
  }, [enabled, node, threshold])

  return { ref, inView }
}
