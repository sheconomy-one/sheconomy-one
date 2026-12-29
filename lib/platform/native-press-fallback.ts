/**
 * Keeps Tamagui presses reliable on iOS and Android.
 *
 * Tamagui delivers every native `onPress` through react-native-gesture-handler.
 * In teleported sheets those recognizers sometimes never activate, so the
 * control looks dead. The same view also claims the React responder, so when
 * that touch ends without a gesture-handler press we deliver it from there.
 *
 * Exactly one press is delivered per touch, to the innermost control that took
 * the responder.
 */

type PressCallbacks = {
  onPressIn?: (event: any) => void
  onPressOut?: (event: any) => void
  onPress?: (event: any) => void
  onLongPress?: (event: any) => void
}

type CallbacksRef = { current: PressCallbacks }

type Target = { callbacks: CallbacksRef; delayLongPress: number }

type Touch = {
  target: Target
  x: number
  y: number
  active: boolean
  handled: boolean
  cancelled: boolean
  external: boolean
  pressedIn: boolean
  startedAt: number
  endedAt: number
  event: any
  longPressTimer: ReturnType<typeof setTimeout> | null
  pending: (() => void) | null
  pendingTimer: ReturnType<typeof setTimeout> | null
}

const MOVE_CANCEL = 12
const FALLBACK_DELAY = 60
/** How long after release a late gesture-handler event still belongs to the touch. */
const LATE_GESTURE_WINDOW = 200

let touch: Touch | null = null

function externalOwner() {
  const state = (globalThis as any).__tamagui_press_state__
  return state?.ownerSource === 'external' && Date.now() - (state.timestamp ?? 0) < 2000
}

function toPressEvent(event: any) {
  const native = event?.nativeEvent ?? {}
  const nativeEvent = {
    locationX: native.locationX ?? 0,
    locationY: native.locationY ?? 0,
    pageX: native.pageX ?? 0,
    pageY: native.pageY ?? 0,
    identifier: native.identifier,
    timestamp: native.timestamp ?? Date.now(),
    target: native.target,
    touches: [],
    changedTouches: [],
  }
  return {
    x: nativeEvent.locationX,
    y: nativeEvent.locationY,
    absoluteX: nativeEvent.pageX,
    absoluteY: nativeEvent.pageY,
    nativeEvent,
    target: event?.target,
    currentTarget: event?.currentTarget,
    timeStamp: event?.timeStamp ?? Date.now(),
    defaultPrevented: false,
    preventDefault() {},
    stopPropagation() {},
    persist() {},
    isDefaultPrevented: () => false,
    isPropagationStopped: () => false,
  }
}

function clearLongPress(t: Touch) {
  if (t.longPressTimer) clearTimeout(t.longPressTimer)
  t.longPressTimer = null
}

function flushPending() {
  const t = touch
  if (!t?.pending) return
  if (t.pendingTimer) clearTimeout(t.pendingTimer)
  const run = t.pending
  t.pending = null
  t.pendingTimer = null
  run()
}

function currentTouch(): Touch | null {
  const t = touch
  if (!t) return null
  const now = Date.now()
  if (t.active) return now - t.startedAt < 10_000 ? t : null
  if (t.pending || now - t.endedAt < LATE_GESTURE_WINDOW) return t
  return null
}

/** The touch a gesture-handler event belongs to, if the responder saw it. */
function touchForGesture(source: Target, event: any): Touch | null {
  const t = currentTouch()
  if (!t || t.external || !t.target.callbacks.current.onPress) return null
  if (!t.active && t.target !== source) {
    const x = event?.absoluteX
    const y = event?.absoluteY
    if (typeof x !== 'number' || typeof y !== 'number') return null
    if (Math.hypot(x - t.x, y - t.y) > MOVE_CANCEL * 2) return null
  }
  return t
}

function deliverFromGesture(
  source: Target,
  kind: 'onPress' | 'onLongPress',
  event: any,
) {
  const t = touchForGesture(source, event)
  if (!t) {
    source.callbacks.current[kind]?.(event)
    return
  }
  if (t.handled) return
  t.handled = true
  clearLongPress(t)
  const target = t.target.callbacks.current
  if (t.target !== source && !t.pressedIn) target.onPressIn?.(event)
  target[kind]?.(event)
  if (t.target !== source && !t.pressedIn) target.onPressOut?.(event)
}

function releaseVisual(t: Touch) {
  if (!t.pressedIn) return
  t.pressedIn = false
  t.target.callbacks.current.onPressOut?.(t.event)
}

function compose(theirs: ((event: any) => void) | undefined, ours: (event: any) => void) {
  if (!theirs) return ours
  return (event: any) => {
    theirs(event)
    ours(event)
  }
}

const claim = () => true

function responderProps(target: Target, props: Record<string, any>) {
  const own = () => (touch && touch.target === target ? touch : null)

  return {
    onStartShouldSetResponder: claim,
    onResponderGrant: compose(props.onResponderGrant, (event) => {
      flushPending()
      if (touch) clearLongPress(touch)
      const pressEvent = toPressEvent(event)
      const t: Touch = {
        target,
        x: pressEvent.absoluteX,
        y: pressEvent.absoluteY,
        active: true,
        handled: false,
        cancelled: false,
        external: externalOwner(),
        pressedIn: false,
        startedAt: Date.now(),
        endedAt: 0,
        event: pressEvent,
        longPressTimer: null,
        pending: null,
        pendingTimer: null,
      }
      touch = t
      if (!t.external && target.callbacks.current.onLongPress) {
        t.longPressTimer = setTimeout(() => {
          t.longPressTimer = null
          if (touch !== t || !t.active || t.handled || t.cancelled || externalOwner()) return
          t.handled = true
          if (!t.pressedIn) {
            t.pressedIn = true
            target.callbacks.current.onPressIn?.(t.event)
          }
          target.callbacks.current.onLongPress?.(t.event)
        }, target.delayLongPress + FALLBACK_DELAY)
      }
    }),
    onResponderMove: compose(props.onResponderMove, (event) => {
      const t = own()
      if (!t || t.cancelled) return
      const native = event.nativeEvent ?? {}
      if (Math.hypot((native.pageX ?? t.x) - t.x, (native.pageY ?? t.y) - t.y) > MOVE_CANCEL) {
        t.cancelled = true
        clearLongPress(t)
        releaseVisual(t)
      }
    }),
    onResponderRelease: compose(props.onResponderRelease, (event) => {
      const t = own()
      if (!t || !t.active) return
      t.active = false
      t.endedAt = Date.now()
      clearLongPress(t)
      if (t.handled || t.cancelled || t.external || externalOwner()) {
        releaseVisual(t)
        return
      }
      const releaseEvent = toPressEvent(event)
      t.pending = () => {
        if (t.handled || t.cancelled || externalOwner()) {
          releaseVisual(t)
          return
        }
        const callbacks = target.callbacks.current
        if (!callbacks.onPress) return
        t.handled = true
        if (!t.pressedIn) {
          t.pressedIn = true
          callbacks.onPressIn?.(releaseEvent)
        }
        callbacks.onPress(releaseEvent)
        releaseVisual(t)
      }
      t.pendingTimer = setTimeout(() => {
        if (touch === t) flushPending()
      }, FALLBACK_DELAY)
    }),
    onResponderTerminate: compose(props.onResponderTerminate, () => {
      const t = own()
      if (!t) return
      t.active = false
      t.endedAt = Date.now()
      clearLongPress(t)
      releaseVisual(t)
    }),
  }
}

function create(gh: { createPressGesture: (config: any) => any }, callbacks: CallbacksRef, config: any) {
  const target: Target = { callbacks, delayLongPress: config.delayLongPress ?? 500 }
  const gesture = gh.createPressGesture({
    ...config,
    onPressIn: (event: any) => {
      const t = currentTouch()
      if (t && t.target === target) {
        if (t.pressedIn) return
        t.pressedIn = true
      }
      config.onPressIn?.(event)
    },
    onPressOut: (event: any) => {
      const t = touch
      if (t && t.target === target) {
        // The fallback still owns the pressed state until it delivers.
        if (t.pending && !t.handled) return
        t.pressedIn = false
      }
      config.onPressOut?.(event)
    },
    onPress: (event: any) => deliverFromGesture(target, 'onPress', event),
    onLongPress: (event: any) => deliverFromGesture(target, 'onLongPress', event),
  })
  if (gesture) {
    gesture.__sheconomyNativePress = (props: Record<string, any>) => responderProps(target, props)
  }
  return gesture
}

export const nativePressFallback = { create }

;(globalThis as any).__sheconomyNativePress = nativePressFallback
