import { Platform } from 'react-native'
import { createContext, useCallback, useContext, useState, useSyncExternalStore } from 'react'

import { YStack } from '~/components/ui/chrome'
import { useAppLayout } from '~/hooks/useAppLayout'

type AppBarScrollStore = {
  setScrollY: (y: number) => void
  getScrollY: () => number
  subscribe: (listener: () => void) => () => void
}

function createStore(): AppBarScrollStore {
  let scrollY = 0
  const listeners = new Set<() => void>()
  return {
    getScrollY: () => scrollY,
    setScrollY: (y) => {
      if (y === scrollY) return
      scrollY = y
      listeners.forEach((listener) => listener())
    },
    subscribe: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

const fallbackStore: AppBarScrollStore = {
  getScrollY: () => 0,
  setScrollY: () => {},
  subscribe: () => () => {},
}

const AppBarScrollContext = createContext<AppBarScrollStore>(fallbackStore)

/**
 * Scroll offset lives in a store so each scroll frame only reaches the
 * subscribers that care, instead of re-rendering every page scroller.
 */
export function AppBarScrollProvider({ children }: { children: React.ReactNode }) {
  const [store] = useState(createStore)
  const { isDesktopWeb } = useAppLayout()
  const useDocumentScroll = Platform.OS === 'web' && isDesktopWeb

  return (
    <AppBarScrollContext.Provider value={store}>
      <YStack flex={useDocumentScroll ? undefined : 1} width="100%" maxWidth="100%">
        {children}
      </YStack>
    </AppBarScrollContext.Provider>
  )
}

export function useAppBarScroll() {
  return useContext(AppBarScrollContext)
}

/** Re-renders only when the offset crosses `threshold`. */
export function useAppBarScrolledPast(threshold: number) {
  const store = useContext(AppBarScrollContext)
  const getSnapshot = useCallback(() => store.getScrollY() > threshold, [store, threshold])
  return useSyncExternalStore(store.subscribe, getSnapshot, () => false)
}
