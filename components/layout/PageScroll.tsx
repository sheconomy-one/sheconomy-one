import { usePathname } from 'one'
import { useEffect, useRef, type ElementRef } from 'react'
import { Platform, View } from 'react-native'
import type { NativeSyntheticEvent, NativeScrollEvent } from 'react-native'

import { ScrollView, YStack } from '~/components/ui/chrome'
import { setSellerLandingPageScrollController } from '~/components/seller-landing/seller-application-form'
import { scrollHostTransformReset } from '~/lib/layout/styles'
import { useAppBarScroll } from '~/components/navigation/AppBarScrollContext'
import { usePullToRefresh } from '~/hooks/usePullToRefresh'
import { useAppLayout } from '~/hooks/useAppLayout'
import { useKeyboardVisible } from '~/hooks/useKeyboardVisible'
import { useAppUi } from '~/lib/theme/useAppUi'
import { notifyViewportChanged } from '~/lib/layout/viewport-scroll'
import { canUseWindowEventListeners } from '~/lib/platform/window-events'
import { isSellerLandingPath } from '~/lib/routes'
import { useKeepAlivePathname } from '~/lib/navigation/keep-alive-route'
import { recallScroll, rememberScroll } from '~/lib/navigation/scroll-memory'

type PageScrollProps = {
  children: React.ReactNode
  /** Pull-down (drag-down) refresh — works on iOS/Android and touch web scroll. */
  onRefresh?: () => void | Promise<void>
  refreshing?: boolean
}

/**
 * Cross-platform scroll container.
 * Web desktop: natural document flow (window scroll) so footer follows content.
 * Native + mobile web: flex ScrollView between sticky header and bottom tabs.
 *
 * Requires a stretch parent on mobile/native. Do not wrap document-scroll routes
 * (desktop commerce/class/co-work) in `flex:1; minHeight:0` — that clips content
 * and kills window scrolling.
 */
export function PageScroll({ children, onRefresh, refreshing }: PageScrollProps) {
  const { isDesktop, isDesktopWeb, mobileTabBarOffset } = useAppLayout()
  const keyboardVisible = useKeyboardVisible()
  const pathname = useKeepAlivePathname(usePathname())
  const { setScrollY } = useAppBarScroll()
  const ui = useAppUi()
  const { refreshControl, webPullHandlers, runRefresh } = usePullToRefresh({
    onRefresh,
    refreshing,
  })
  const scrollRef = useRef<ElementRef<typeof ScrollView> | null>(null)
  const lastYRef = useRef(0)
  // Ignore the mount-time scrollTop 0 so a remount cannot wipe the saved offset.
  const restoringRef = useRef(recallScroll(pathname) > 0)

  useEffect(() => {
    setSellerLandingPageScrollController({
      scrollToEnd: () => {
        const node = scrollRef.current as {
          scrollToEnd?: (opts?: { animated?: boolean }) => void
        } | null
        node?.scrollToEnd?.({ animated: false })
      },
      scrollToOffset: (y: number) => {
        const node = scrollRef.current as {
          scrollTo?: (opts: { y: number; animated?: boolean }) => void
        } | null
        node?.scrollTo?.({ y, animated: false })
      },
    })
    return () => setSellerLandingPageScrollController(null)
  }, [])

  useEffect(() => {
    return () => setScrollY(0)
  }, [setScrollY])

  function handleScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const y = event.nativeEvent.contentOffset.y
    lastYRef.current = y
    setScrollY(y)
    if (!restoringRef.current) rememberScroll(pathname, y)
    notifyViewportChanged()
  }

  const useDocumentScroll = Platform.OS === 'web' && isDesktopWeb

  useEffect(() => {
    const target = recallScroll(pathname)
    if (target <= 0) {
      restoringRef.current = false
      return
    }

    restoringRef.current = true
    let cancelled = false
    let attempts = 0
    const restore = () => {
      if (cancelled) return
      attempts += 1
      if (useDocumentScroll && typeof window !== 'undefined') {
        window.scrollTo(0, target)
        lastYRef.current = window.scrollY
        if (Math.abs(window.scrollY - target) < 2 || attempts >= 45) {
          restoringRef.current = false
          return
        }
      } else {
        const node = scrollRef.current as {
          scrollTo?: (opts: { y: number; animated?: boolean }) => void
          getScrollableNode?: () => unknown
        } | null
        const raw = node?.getScrollableNode?.() ?? node
        const el = raw as { scrollHeight?: number; clientHeight?: number } | null
        const max =
          el && typeof el.scrollHeight === 'number' && typeof el.clientHeight === 'number'
            ? Math.max(0, el.scrollHeight - el.clientHeight)
            : target
        const y = Math.min(target, max)
        node?.scrollTo?.({ y, animated: false })
        if (attempts >= 45) {
          restoringRef.current = false
          return
        }
      }
      requestAnimationFrame(restore)
    }
    const frame = requestAnimationFrame(restore)
    const stopRestore = () => {
      cancelled = true
      restoringRef.current = false
    }
    if (canUseWindowEventListeners()) {
      window.addEventListener('wheel', stopRestore, { passive: true })
      window.addEventListener('touchmove', stopRestore, { passive: true })
      window.addEventListener('keydown', stopRestore)
    }
    return () => {
      cancelled = true
      restoringRef.current = false
      cancelAnimationFrame(frame)
      if (canUseWindowEventListeners() && typeof window.removeEventListener === 'function') {
        window.removeEventListener('wheel', stopRestore)
        window.removeEventListener('touchmove', stopRestore)
        window.removeEventListener('keydown', stopRestore)
      }
      const y =
        useDocumentScroll && typeof window !== 'undefined' ? window.scrollY : lastYRef.current
      if (y > 0) rememberScroll(pathname, y)
    }
  }, [pathname, useDocumentScroll])

  useEffect(() => {
    if (!useDocumentScroll || typeof window === 'undefined') return
    const onScroll = () => {
      lastYRef.current = window.scrollY
      if (!restoringRef.current) rememberScroll(pathname, window.scrollY)
      setScrollY(window.scrollY)
      notifyViewportChanged()
    }
    if (!canUseWindowEventListeners()) return
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      if (typeof window.removeEventListener === 'function') {
        window.removeEventListener('scroll', onScroll)
      }
      if (window.scrollY > 0) rememberScroll(pathname, window.scrollY)
    }
  }, [pathname, setScrollY, useDocumentScroll])

  if (useDocumentScroll) {
    return (
      <YStack
        width="100%"
        maxWidth="100%"
        alignSelf="stretch"
        flexGrow={1}
        flexShrink={0}
        backgroundColor={ui.background}
        style={{ flex: '1 0 auto' }}
      >
        {onRefresh ? (
          <YStack
            alignItems="center"
            paddingVertical="$2"
            cursor="pointer"
            onPress={() => void runRefresh()}
            hoverStyle={{ opacity: 0.85 }}
            accessibilityRole="button"
            accessibilityLabel="Refresh"
          >
            {/* Subtle desktop affordance — drag-down is for touch/native. */}
          </YStack>
        ) : null}
        {children}
      </YStack>
    )
  }

  // Reserve space only when the mobile tab dock is actually shown (not desktop and not while keyboard is open).
  const bottomInset =
    isDesktop || keyboardVisible || isSellerLandingPath(pathname) ? 0 : mobileTabBarOffset

  const scroller = (
    <ScrollView
      ref={scrollRef}
      flex={1}
      width="100%"
      maxWidth="100%"
      backgroundColor={ui.background}
      onScroll={handleScroll}
      scrollEventThrottle={16}
      showsVerticalScrollIndicator
      keyboardShouldPersistTaps="handled"
      nestedScrollEnabled
      refreshControl={refreshControl}
      {...(webPullHandlers as object)}
      style={
        Platform.OS === 'web'
          ? ({
              flex: 1,
              minHeight: 0,
              height: '100%',
              overflowY: 'auto',
              WebkitOverflowScrolling: 'touch',
              marginBottom: bottomInset,
              ...scrollHostTransformReset(),
            } as const)
          : ({ flex: 1, minHeight: 0 } as const)
      }
      contentContainerStyle={{
        width: '100%',
        maxWidth: '100%',
        flexGrow: 1,
        backgroundColor: ui.background,
        paddingBottom: Platform.OS === 'web' ? 0 : 32,
      }}
    >
      {children}
    </ScrollView>
  )

  if (Platform.OS === 'web') return scroller

  return (
    <View style={{ flex: 1, minHeight: 0, width: '100%' }}>
      {scroller}
    </View>
  )
}
