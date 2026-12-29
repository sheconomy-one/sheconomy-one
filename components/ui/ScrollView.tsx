import { createContext, forwardRef, useCallback, useContext, useEffect, useRef } from 'react'
import type { ComponentProps, ElementRef } from 'react'
import {
  Platform,
  ScrollView as RNScrollView,
  StyleSheet,
  TextInput,
  type ScrollViewProps as RNScrollViewProps,
} from 'react-native'
import { createComponent, ScrollView as TamaguiScrollView } from 'tamagui'
import { useKeyboardBottomInset } from '~/hooks/useKeyboardVisible'

type ScrollViewProps = ComponentProps<typeof TamaguiScrollView>

// Tamagui strips `onScroll` on native as a web-only prop, so carry it under
// another name and restore it on the underlying React Native ScrollView.
const NativeScrollHost = forwardRef<
  RNScrollView,
  RNScrollViewProps & { nativeOnScroll?: RNScrollViewProps['onScroll'] }
>(function NativeScrollHost({ nativeOnScroll, ...props }, ref) {
  return <RNScrollView ref={ref} {...props} onScroll={nativeOnScroll ?? props.onScroll} />
})

const NativeStyledScrollView =
  Platform.OS === 'web'
    ? null
    : (createComponent({
        ...(TamaguiScrollView as unknown as { staticConfig: object }).staticConfig,
        Component: NativeScrollHost,
      } as never) as unknown as typeof TamaguiScrollView)

/**
 * True inside a container that already lifts itself above the keyboard (bottom
 * sheets padded by the keyboard height). iOS measures the keyboard overlap
 * before that container moves and never re-measures, so its automatic inset
 * would leave a keyboard-tall blank band and `scrollToEnd` would land in it.
 */
export const KeyboardAvoidedByParentContext = createContext(false)

const FOCUSED_INPUT_CLEARANCE = 40

/** Scroll so the focused text field inside `scroller` sits fully above the keyboard. */
export function revealFocusedInput(scroller: RNScrollView | null | undefined) {
  if (Platform.OS === 'web' || !scroller) return
  try {
    const input = TextInput.State.currentlyFocusedInput()
    const host = scroller.getNativeScrollRef?.()
    const inner = (scroller as RNScrollView & { getInnerViewRef?: () => typeof host }).getInnerViewRef?.()
    if (!input || !host || !inner) return
    const container = inner as unknown as { contains?: (node: unknown) => boolean }
    if (container.contains && !container.contains(input)) return
    input.measureLayout(
      inner,
      (_x, contentY, _w, inputHeight) => {
        host.measureInWindow((_hx, hostY, _hw, hostHeight) => {
          input.measureInWindow((_ix, inputY) => {
            if (hostHeight <= 0) return
            const overflow = inputY + inputHeight + FOCUSED_INPUT_CLEARANCE - (hostY + hostHeight)
            const above = hostY - inputY
            const offset = contentY - (inputY - hostY)
            if (overflow > 0) {
              // Never push the top of a tall field off screen.
              const delta = Math.min(overflow, Math.max(0, inputY - hostY - FOCUSED_INPUT_CLEARANCE))
              if (delta > 0) scroller.scrollTo({ y: offset + delta, animated: true })
            } else if (above > 0) {
              scroller.scrollTo({
                y: Math.max(0, offset - above - FOCUSED_INPUT_CLEARANCE),
                animated: true,
              })
            }
          })
        })
      },
      () => {},
    )
  } catch {
    // The field or scroller unmounted mid-measure.
  }
}

/** Reveal the focused field once the layout has settled around the keyboard. */
export function useRevealFocusedInput(scrollerRef: { current: unknown }, enabled: boolean) {
  const keyboardHeight = useKeyboardBottomInset()
  const active = enabled && Platform.OS !== 'web' && keyboardHeight > 0
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const schedule = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      timerRef.current = null
      revealFocusedInput(scrollerRef.current as RNScrollView)
    }, 150)
  }, [scrollerRef])

  useEffect(() => {
    if (!active) return
    schedule()
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [active, keyboardHeight, schedule])

  // Moving between fields keeps the keyboard up, so reveal on focus too.
  return active ? schedule : undefined
}

/**
 * Cross-platform ScrollView with automatic software-keyboard avoidance.
 *
 * On iOS and Android (especially in edge-to-edge / transparent system bar modes),
 * the software keyboard overlays the window. This ensures all vertical scroll
 * views automatically expand their scrollable padding so focused inputs and text
 * boxes are never obscured behind the keyboard UI.
 */
export const ScrollView = forwardRef<ElementRef<typeof TamaguiScrollView>, ScrollViewProps>(
  function ScrollView(props, ref) {
    const keyboardHeight = useKeyboardBottomInset()
    const parentAvoidsKeyboard = useContext(KeyboardAvoidedByParentContext)
    const isVertical = !props.horizontal
    const avoidsKeyboard = Platform.OS !== 'web' && isVertical && !parentAvoidsKeyboard
    const scrollerRef = useRef<ElementRef<typeof TamaguiScrollView> | null>(null)
    const setRef = useCallback(
      (node: ElementRef<typeof TamaguiScrollView> | null) => {
        scrollerRef.current = node
        if (typeof ref === 'function') ref(node)
        else if (ref) ref.current = node
      },
      [ref],
    )
    const reveal = useRevealFocusedInput(scrollerRef, isVertical && props.scrollEnabled !== false)
    const { onFocus } = props
    const handleFocus = useCallback(
      (event: Parameters<NonNullable<ScrollViewProps['onFocus']>>[0]) => {
        onFocus?.(event)
        reveal?.()
      },
      [onFocus, reveal],
    )

    const flattenedContentStyle = (StyleSheet.flatten(props.contentContainerStyle as never) || {}) as {
      paddingBottom?: unknown
      paddingVertical?: unknown
      padding?: unknown
    }
    const declaredPaddingBottom =
      flattenedContentStyle.paddingBottom ??
      flattenedContentStyle.paddingVertical ??
      flattenedContentStyle.padding
    const existingPaddingBottom =
      typeof declaredPaddingBottom === 'number' ? declaredPaddingBottom : 0

    // With AppShell already shrinking the viewport to the top of the software keyboard,
    // add comfortable scroll clearance so the lowest input doesn't sit flush against the keyboard edge.
    const mergedContentStyle =
      Platform.OS !== 'web' && isVertical && keyboardHeight > 0 && existingPaddingBottom < 32
        ? ({ ...flattenedContentStyle, paddingBottom: 32 } as ScrollViewProps['contentContainerStyle'])
        : props.contentContainerStyle

    const Host = NativeStyledScrollView ?? TamaguiScrollView

    return (
      <Host
        ref={setRef}
        {...(NativeStyledScrollView && props.onScroll
          ? ({ nativeOnScroll: props.onScroll } as object)
          : null)}
        keyboardShouldPersistTaps="always"
        keyboardDismissMode="none"
        {...(avoidsKeyboard ? { automaticallyAdjustKeyboardInsets: true } : null)}
        {...props}
        {...(reveal ? { onFocus: handleFocus } : null)}
        contentContainerStyle={mergedContentStyle}
      />
    )
  },
)
