import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nativePressFallback } from '~/lib/platform/native-press-fallback'

function mount(extra: Record<string, unknown> = {}) {
  const callbacks = {
    current: { onPress: vi.fn(), onPressIn: vi.fn(), onPressOut: vi.fn(), ...extra } as Record<string, any>,
  }
  let gesture: Record<string, any> = {}
  const created = nativePressFallback.create(
    {
      createPressGesture: (config) => {
        gesture = {}
        gesture.config = config
        return gesture
      },
    },
    callbacks,
    {
      onPress: (e: unknown) => callbacks.current.onPress?.(e),
      onPressIn: (e: unknown) => callbacks.current.onPressIn?.(e),
      onPressOut: (e: unknown) => callbacks.current.onPressOut?.(e),
      onLongPress: (e: unknown) => callbacks.current.onLongPress?.(e),
    },
  )
  return {
    cb: callbacks.current,
    gesture: gesture.config,
    responder: created.__sheconomyNativePress({}),
  }
}

const at = (x = 10, y = 10) => ({ nativeEvent: { pageX: x, pageY: y, locationX: 1, locationY: 1 } })

describe('nativePressFallback', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.advanceTimersByTime(1000)
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('delivers a press when the gesture handler stays silent', () => {
    const { cb, responder } = mount()
    responder.onResponderGrant(at())
    responder.onResponderRelease(at())
    vi.advanceTimersByTime(100)
    expect(cb.onPress).toHaveBeenCalledTimes(1)
    expect(cb.onPressOut).toHaveBeenCalledTimes(1)
  })

  it('does not double fire when both paths report the tap', () => {
    const a = mount()
    a.responder.onResponderGrant(at())
    a.responder.onResponderRelease(at())
    a.gesture.onPress({})
    vi.advanceTimersByTime(100)
    expect(a.cb.onPress).toHaveBeenCalledTimes(1)

    a.responder.onResponderGrant(at())
    a.responder.onResponderRelease(at())
    vi.advanceTimersByTime(100)
    a.gesture.onPress({})
    expect(a.cb.onPress).toHaveBeenCalledTimes(2)
  })

  it('routes the press to the control under the finger', () => {
    const sheet = mount()
    const under = mount()
    sheet.responder.onResponderGrant(at())
    sheet.responder.onResponderTerminate(at())
    under.gesture.onPress({ absoluteX: 10, absoluteY: 10 })
    expect(sheet.cb.onPress).toHaveBeenCalledTimes(1)
    expect(under.cb.onPress).not.toHaveBeenCalled()
  })

  it('ignores scrolls and cancelled touches', () => {
    const { cb, responder } = mount()
    responder.onResponderGrant(at())
    responder.onResponderMove(at(10, 60))
    responder.onResponderRelease(at(10, 60))
    responder.onResponderGrant(at())
    responder.onResponderTerminate(at())
    vi.advanceTimersByTime(100)
    expect(cb.onPress).not.toHaveBeenCalled()
  })

  it('keeps gesture presses that have no responder', () => {
    const { cb, gesture } = mount()
    gesture.onPress({ absoluteX: 300, absoluteY: 300 })
    gesture.onPress({ absoluteX: 300, absoluteY: 300 })
    expect(cb.onPress).toHaveBeenCalledTimes(2)
  })

  it('falls back to long press for held touches', () => {
    const onLongPress = vi.fn()
    const { cb, responder } = mount({ onLongPress })
    responder.onResponderGrant(at())
    vi.advanceTimersByTime(700)
    responder.onResponderRelease(at())
    vi.advanceTimersByTime(100)
    expect(onLongPress).toHaveBeenCalledTimes(1)
    expect(cb.onPress).not.toHaveBeenCalled()
  })
})
