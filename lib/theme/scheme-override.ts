import { createContext, createElement, useContext, useEffect, useState, type ReactNode } from 'react'
import { Theme, useThemeName } from 'tamagui'

export type ColorScheme = 'light' | 'dark'

const ForcedSchemeContext = createContext<ColorScheme | null>(null)

/**
 * Pin a subtree to one color scheme regardless of the user's theme.
 *
 * Tamagui's nested `<Theme>` alone is not enough: async meeting chunks can end
 * up with a duplicated `@tamagui/core`, so `useThemeName()` there falls back to
 * the root scheme after the first render. JS token hooks read this context.
 */
export function ForcedScheme({ scheme, children }: { scheme: ColorScheme; children: ReactNode }) {
  return createElement(
    ForcedSchemeContext.Provider,
    { value: scheme },
    createElement(Theme, { name: scheme }, children),
  )
}

export function useForcedScheme(): ColorScheme | null {
  return useContext(ForcedSchemeContext)
}

function readDomScheme(): ColorScheme | null {
  if (typeof document === 'undefined') return null
  const root = document.documentElement.classList
  if (root.contains('t_dark')) return 'dark'
  if (root.contains('t_light')) return 'light'
  return null
}

export function useResolvedScheme(): ColorScheme {
  const forced = useContext(ForcedSchemeContext)
  const themeName = useThemeName()
  // Start from Tamagui so SSR HTML and the first client render match. The
  // blocking theme script may already have painted `t_dark` on <html>.
  const [domScheme, setDomScheme] = useState<ColorScheme | null>(null)

  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return
    const sync = () => setDomScheme(readDomScheme())
    sync()
    const observer = new MutationObserver(sync)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  if (forced) return forced
  if (domScheme) return domScheme
  return themeName === 'dark' ? 'dark' : 'light'
}
