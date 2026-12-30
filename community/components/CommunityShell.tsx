import { usePathname } from 'one'
import { Platform, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native'
import { useRef, useState, type ElementRef } from 'react'

import { CommunityLeftSidebar } from '~/community/components/CommunityLeftSidebar'
import { CommunityRightSidebar } from '~/community/components/CommunityRightSidebar'
import { useCommunityUi } from '~/community/lib/community-theme'
import { COMMUNITY_LAYOUT } from '~/community/lib/layout'
import { FullWidthLayout, PageColumns, PageSection } from '~/components/layout/FullWidthLayout'
import { ScrollView, YStack } from '~/components/ui/chrome'
import { useAppLayout } from '~/hooks/useAppLayout'
import { useKeyboardVisible } from '~/hooks/useKeyboardVisible'
import { usePullToRefresh } from '~/hooks/usePullToRefresh'
import { LAYOUT_STRETCH, scrollHostTransformReset } from '~/lib/layout/styles'
import { useKeepAlivePathname } from '~/lib/navigation/keep-alive-route'
import { useScrollMemory } from '~/hooks/useScrollMemory'
import { isCommunityPath } from '~/lib/routes'
import { useAppBarScroll } from '~/components/navigation/AppBarScrollContext'
import { notifyViewportChanged } from '~/lib/layout/viewport-scroll'

import type { ReactNode } from 'react'

type CommunityShellProps = {
  children: ReactNode
  /** @deprecated Feed is always full width between side rails. */
  wide?: boolean
  onRefresh?: () => void | Promise<void>
  refreshing?: boolean
  /**
   * When false, shell does not wrap content in a page ScrollView —
   * child owns scrolling (e.g. FlashList feed). Default true.
   */
  scroll?: boolean
}

/**
 * Full-width social layout.
 * With side rails (desktop web + iPad / large tablets): left/right stay pinned while
 * the center column scrolls — LinkedIn-style sticky sidebars on every
 * community tab (Home, Network, Jobs, …), not only the feed.
 * Phone: page scroll via FullWidthLayout / PageScroll.
 */
export function CommunityShell({
  children,
  onRefresh,
  refreshing,
  scroll = true,
}: CommunityShellProps) {
  const communityUi = useCommunityUi()
  const pathname = useKeepAlivePathname(usePathname())
  const {
    hasSideRails,
    hasDualSideRails,
    isDesktop,
    gutter,
    mobileTabBarOffset,
    desktopHeaderHeight,
  } = useAppLayout()
  const keyboardVisible = useKeyboardVisible()
  const [nativeSlotHeight, setNativeSlotHeight] = useState(0)
  const scrollRef = useRef<ElementRef<typeof ScrollView> | null>(null)
  const rememberCommunityScroll = useScrollMemory(pathname ?? '', scrollRef, scroll)
  const { setScrollY } = useAppBarScroll()
  const onCommunityScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    rememberCommunityScroll(event)
    setScrollY(event.nativeEvent.contentOffset.y)
    notifyViewportChanged()
  }
  const showSidebars = isCommunityPath(pathname)
  const { refreshControl, webPullHandlers } = usePullToRefresh({
    onRefresh: scroll ? onRefresh : undefined,
    refreshing,
  })

  // Sticky rails whenever the layout shows side columns — every community tab.
  if (hasSideRails && showSidebars) {
    // Lock a definite viewport height on web + native tablets. Previously only
    // `isDesktopWeb` got calc(100dvh…), so iPad (Safari + app) grew with content
    // and the sidebars scrolled away with the page.
    // Mobile chrome: fill the shell slot so the feed meets the dock exactly.
    const lockedHeight = isDesktop ? `calc(100dvh - ${desktopHeaderHeight}px)` : '100%'

    return (
      <YStack
        flex={1}
        width="100%"
        maxWidth="100%"
        alignSelf="stretch"
        minHeight={0}
        backgroundColor={communityUi.pageBg}
        onLayout={
          Platform.OS === 'web'
            ? undefined
            : (event) => {
                const next = Math.round(event.nativeEvent.layout.height)
                if (next > 0 && next !== nativeSlotHeight) setNativeSlotHeight(next)
              }
        }
        style={
          Platform.OS === 'web'
            ? ({
                flex: 1,
                minHeight: 0,
                height: lockedHeight,
                maxHeight: lockedHeight,
                marginBottom: isDesktop || keyboardVisible ? 0 : mobileTabBarOffset,
                overflow: 'hidden',
              } as const)
            : ({
                flex: 1,
                minHeight: 0,
                overflow: 'hidden',
                ...(nativeSlotHeight > 0
                  ? { height: nativeSlotHeight, maxHeight: nativeSlotHeight }
                  : null),
              } as const)
        }
      >
        <YStack
          flex={1}
          minHeight={0}
          width="100%"
          paddingHorizontal={gutter}
          paddingTop="$3"
          paddingBottom={isDesktop ? '$3' : 0}
        >
          <PageColumns
            gap={COMMUNITY_LAYOUT.columnGap}
            flex={1}
            minHeight={0}
            alignItems="stretch"
          >
            <CommunityLeftSidebar pin="viewport" />

            {scroll ? (
              <ScrollView
                ref={scrollRef}
                flex={1}
                minWidth={0}
                minHeight={0}
                showsVerticalScrollIndicator
                refreshControl={refreshControl}
                onScroll={onCommunityScroll}
                scrollEventThrottle={16}
                {...(webPullHandlers as object)}
                style={
                  {
                    flex: 1,
                    minHeight: 0,
                    ...(Platform.OS === 'web'
                      ? {
                          height: '100%',
                          overflowY: 'auto',
                          WebkitOverflowScrolling: 'touch',
                        }
                      : null),
                    ...scrollHostTransformReset(),
                  } as const
                }
                contentContainerStyle={{
                  width: '100%',
                  maxWidth: '100%',
                  flexGrow: 1,
                  gap: 12,
                  paddingBottom: 28,
                }}
              >
                <YStack
                  flex={1}
                  minWidth={0}
                  gap="$3"
                  backgroundColor={communityUi.pageBg}
                  {...LAYOUT_STRETCH}
                >
                  {children}
                </YStack>
              </ScrollView>
            ) : (
              <YStack
                flex={1}
                minWidth={0}
                minHeight={0}
                gap="$3"
                backgroundColor={communityUi.pageBg}
                style={{ minHeight: 0, flex: 1, overflow: 'hidden' }}
                {...LAYOUT_STRETCH}
              >
                {children}
              </YStack>
            )}

            {hasDualSideRails ? <CommunityRightSidebar pin="viewport" /> : null}
          </PageColumns>
        </YStack>
      </YStack>
    )
  }

  return (
    <FullWidthLayout
      scroll={scroll}
      backgroundColor={communityUi.pageBg}
      onRefresh={scroll ? onRefresh : undefined}
      refreshing={scroll ? refreshing : undefined}
      flex={1}
    >
      <PageSection
        paddingTop="$3"
        paddingBottom={scroll ? '$3' : 0}
        flex={scroll ? undefined : 1}
        minHeight={scroll ? undefined : 0}
      >
        <YStack
          flex={scroll ? undefined : 1}
          minWidth={0}
          minHeight={scroll ? undefined : 0}
          gap="$3"
          // Child-owned lists run flush to the tab bar and pad their own content end.
          paddingBottom={scroll ? 12 : 0}
          backgroundColor={communityUi.pageBg}
          {...LAYOUT_STRETCH}
        >
          {children}
        </YStack>
      </PageSection>
    </FullWidthLayout>
  )
}
