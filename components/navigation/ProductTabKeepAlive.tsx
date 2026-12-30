import { useRef, type ComponentType, type ReactNode } from 'react'
import { Platform, View } from 'react-native'
import { usePathname } from 'one'

import { ChatScreen } from '~/chat/screens/ChatScreen'
import { ClassesKeepAliveScreen } from '~/class/screens/ClassesKeepAliveScreen'
import { CoWorkScreen } from '~/co-work/screens/CoWorkScreen'
import { StoreHomeKeepAliveScreen } from '~/commerce/screens/StoreHomeKeepAliveScreen'
import { CommunityFeedScreen } from '~/community/screens/CommunityFeedScreen'
import {
  KeepAliveRouteContext,
  keepAlivePanePath,
  keepAlivePath,
} from '~/lib/navigation/keep-alive-route'

type ProductTabKeepAliveProps = {
  children: ReactNode
}

/**
 * Commerce home / Community / Chat / Class / Co-Work stay mounted after the first visit.
 * Slot must remain mounted on every path — unmounting it freezes the router
 * and tab presses stop changing the URL.
 */
const KEEP_MOUNTED_SCREENS: Record<string, ComponentType> = {
  '/': StoreHomeKeepAliveScreen,
  '/community': CommunityFeedScreen,
  '/chat': ChatScreen,
  '/class': ClassesKeepAliveScreen,
  '/co-work': CoWorkScreen,
}

export function ProductTabKeepAlive({ children }: ProductTabKeepAliveProps) {
  const pathname = usePathname()
  const activePath = keepAlivePath(pathname)
  const visitedRef = useRef<Set<string>>(new Set())

  if (activePath && KEEP_MOUNTED_SCREENS[activePath]) {
    visitedRef.current.add(activePath)
  }

  const mountedPaths = [...visitedRef.current]

  const panes = (
    <>
      {mountedPaths.map((path) => {
        const Screen = KEEP_MOUNTED_SCREENS[path]
        if (!Screen) return null
        const active = path === activePath
        return (
          <KeepAliveRouteContext.Provider
            key={path}
            value={{ path: keepAlivePanePath(path, pathname), active }}
          >
            <View
              collapsable={false}
              pointerEvents={active ? 'auto' : 'none'}
              accessibilityElementsHidden={!active}
              importantForAccessibility={active ? 'yes' : 'no-hide-descendants'}
              aria-hidden={!active}
              style={
                active
                  ? Platform.OS === 'web'
                    ? ({ display: 'contents' } as const)
                    : ({ flex: 1, minHeight: 0, width: '100%' } as const)
                  : Platform.OS === 'web'
                    ? ({ display: 'none' } as const)
                    : ({
                        // Keep layout so FlashList / image views do not collapse
                        // to a blank pane when the tab is shown again.
                        position: 'absolute',
                        top: 0,
                        right: 0,
                        bottom: 0,
                        left: 0,
                        opacity: 0,
                        zIndex: -1,
                      } as const)
              }
            >
              <Screen />
            </View>
          </KeepAliveRouteContext.Provider>
        )
      })}
      {children}
    </>
  )

  if (Platform.OS === 'web') return panes

  return (
    <View collapsable={false} style={{ flex: 1, minHeight: 0, width: '100%' }}>
      {panes}
    </View>
  )
}
