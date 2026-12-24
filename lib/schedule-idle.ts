import { Platform } from 'react-native'

/** Run work after first paint / idle — keeps secondary widgets off the critical path. */
export function scheduleIdle(run: () => void, timeoutMs = 2500): () => void {
  let cancelled = false
  let ran = false
  const safeRun = () => {
    if (cancelled || ran) return
    ran = true
    run()
  }

  let rafId: number | null = null
  let idleId: number | null = null
  let timer: ReturnType<typeof setTimeout> | null = null
  let fallback: ReturnType<typeof setTimeout> | null = null

  const clear = () => {
    cancelled = true
    if (rafId != null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId)
    }
    if (idleId != null && typeof window !== 'undefined') {
      const w = window as Window & { cancelIdleCallback?: (id: number) => void }
      w.cancelIdleCallback?.(idleId)
    }
    if (timer != null) clearTimeout(timer)
    if (fallback != null) clearTimeout(fallback)
  }

  // Honor short timeouts immediately after the next frame (infinite-scroll prefetch).
  const delayMs = Math.max(0, timeoutMs)

  if (typeof requestAnimationFrame === 'function') {
    rafId = requestAnimationFrame(() => {
      if (cancelled) return
      // `timeoutMs` is a minimum wait on web. requestIdleCallback's timeout is a
      // deadline, so idle pages were mounting home grids ~1–2s in and competing
      // with LCP. Hold secondary work until the delay has actually elapsed.
      // Honor the requested delay on every platform. Native used to cap waits
      // at 300ms, so a 2500ms bootstrap prefetch ran during first paint.
      if (delayMs >= 500) {
        timer = setTimeout(safeRun, delayMs)
        return
      }
      timer = setTimeout(safeRun, delayMs)
    })
    // Keep home rails/grids from staying unmounted when rAF is stalled.
    fallback = setTimeout(safeRun, delayMs + 48)
    return clear
  }

  timer = setTimeout(safeRun, delayMs)
  return clear
}

/**
 * Run work after the next paint so click handlers can update the UI first.
 * Double rAF waits until the browser has committed the current frame.
 * A short timeout still runs the work if animation frames are stalled.
 */
export function afterNextPaint(run: () => void): () => void {
  let cancelled = false
  let ran = false
  let raf1: number | null = null
  let raf2: number | null = null
  let timer: ReturnType<typeof setTimeout> | null = null

  const clear = () => {
    cancelled = true
    if (raf1 != null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(raf1)
    }
    if (raf2 != null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(raf2)
    }
    if (timer != null) clearTimeout(timer)
  }

  const safeRun = () => {
    if (cancelled || ran) return
    ran = true
    run()
  }

  if (typeof requestAnimationFrame === 'function') {
    raf1 = requestAnimationFrame(() => {
      if (cancelled) return
      raf2 = requestAnimationFrame(safeRun)
    })
  }

  // Keep tab presses from hanging when rAF is delayed or paused.
  timer = setTimeout(safeRun, 48)
  return clear
}
