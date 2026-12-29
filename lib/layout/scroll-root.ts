/** Shared scroll-root helpers for infinite lists and viewport mounts. */

export function resolveDomNode(node: unknown): HTMLElement | null {
  if (!node || typeof node !== 'object') return null
  if (typeof HTMLElement !== 'undefined' && node instanceof HTMLElement) return node

  const maybe = node as {
    getScrollableNode?: () => unknown
    getNode?: () => unknown
    _nativeNode?: unknown
  }

  if (typeof maybe.getScrollableNode === 'function') {
    const inner = maybe.getScrollableNode()
    if (typeof HTMLElement !== 'undefined' && inner instanceof HTMLElement) return inner
  }
  if (typeof maybe.getNode === 'function') {
    const inner = maybe.getNode()
    if (typeof HTMLElement !== 'undefined' && inner instanceof HTMLElement) return inner
  }
  if (typeof HTMLElement !== 'undefined' && maybe._nativeNode instanceof HTMLElement) {
    return maybe._nativeNode
  }
  return null
}

/** Nearest overflow scroller above `node`, or null when the window/document scrolls. */
export function nearestScrollRoot(node: HTMLElement): HTMLElement | null {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null
  let el = node.parentElement
  while (el && el !== document.body && el !== document.documentElement) {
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

export function parseRootMarginPx(rootMargin: string | number): number {
  if (typeof rootMargin === 'number') return rootMargin
  const match = String(rootMargin).match(/(-?\d+(?:\.\d+)?)/)
  return match ? Number(match[1]) : 480
}

/** True when `node` is within `marginPx` of the viewport or its nested scroller. */
export function isNearScrollViewport(node: HTMLElement, marginPx: number): boolean {
  const rect = node.getBoundingClientRect()
  if (rect.height === 0 && rect.width === 0) return false

  const root = nearestScrollRoot(node)
  if (root) {
    const rootRect = root.getBoundingClientRect()
    return rect.top <= rootRect.bottom + marginPx && rect.bottom >= rootRect.top - marginPx
  }

  const viewHeight =
    (typeof window !== 'undefined' && (window.innerHeight || document.documentElement.clientHeight)) ||
    0
  return rect.top <= viewHeight + marginPx && rect.bottom >= -marginPx
}
