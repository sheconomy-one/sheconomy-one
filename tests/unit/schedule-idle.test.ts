import { afterEach, describe, expect, it, vi } from 'vitest'

import { afterNextPaint, scheduleIdle } from '~/lib/schedule-idle'

describe('afterNextPaint', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('runs after two animation frames so the click can paint first', () => {
    vi.useFakeTimers()
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      frames.push(cb)
      return frames.length
    })
    vi.stubGlobal('cancelAnimationFrame', vi.fn())

    const run = vi.fn()
    afterNextPaint(run)
    expect(run).not.toHaveBeenCalled()

    frames[0]?.(0)
    expect(run).not.toHaveBeenCalled()

    frames[1]?.(16)
    expect(run).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(80)
    expect(run).toHaveBeenCalledTimes(1)
  })

  it('falls back when animation frames never fire', () => {
    vi.useFakeTimers()
    vi.stubGlobal('requestAnimationFrame', () => 1)
    vi.stubGlobal('cancelAnimationFrame', vi.fn())

    const run = vi.fn()
    afterNextPaint(run)
    expect(run).not.toHaveBeenCalled()

    vi.advanceTimersByTime(48)
    expect(run).toHaveBeenCalledTimes(1)
  })

  it('cancels before the paint frames fire', () => {
    vi.useFakeTimers()
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      frames.push(cb)
      return frames.length
    })
    vi.stubGlobal('cancelAnimationFrame', vi.fn())

    const run = vi.fn()
    const cancel = afterNextPaint(run)
    cancel()
    frames[0]?.(0)
    frames[1]?.(16)
    vi.advanceTimersByTime(80)
    expect(run).not.toHaveBeenCalled()
  })
})

describe('scheduleIdle', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('still runs when animation frames never fire', () => {
    vi.useFakeTimers()
    vi.stubGlobal('requestAnimationFrame', () => 1)
    vi.stubGlobal('cancelAnimationFrame', vi.fn())

    const run = vi.fn()
    scheduleIdle(run, 800)
    expect(run).not.toHaveBeenCalled()

    vi.advanceTimersByTime(848)
    expect(run).toHaveBeenCalledTimes(1)
  })

  it('cancels the stalled-frame fallback', () => {
    vi.useFakeTimers()
    vi.stubGlobal('requestAnimationFrame', () => 1)
    vi.stubGlobal('cancelAnimationFrame', vi.fn())

    const run = vi.fn()
    const cancel = scheduleIdle(run, 800)
    cancel()
    vi.advanceTimersByTime(900)
    expect(run).not.toHaveBeenCalled()
  })

  it('waits the full web delay instead of running at the first idle callback', () => {
    vi.useFakeTimers()
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      frames.push(cb)
      return frames.length
    })
    vi.stubGlobal('cancelAnimationFrame', vi.fn())
    const idle = vi.fn((cb: () => void) => {
      cb()
      return 1
    })
    vi.stubGlobal('requestIdleCallback', idle)

    const run = vi.fn()
    scheduleIdle(run, 800)
    frames[0]?.(0)
    expect(idle).not.toHaveBeenCalled()
    expect(run).not.toHaveBeenCalled()

    vi.advanceTimersByTime(799)
    expect(run).not.toHaveBeenCalled()

    vi.advanceTimersByTime(1)
    expect(run).toHaveBeenCalledTimes(1)
  })
})
