import '@fontsource/figtree/400.css'
import '@fontsource/figtree/600.css'
import '@fontsource/figtree/700.css'

import figtreeLatin400 from '@fontsource/figtree/files/figtree-latin-400-normal.woff2?url'
import figtreeLatin600 from '@fontsource/figtree/files/figtree-latin-600-normal.woff2?url'
import figtreeLatin700 from '@fontsource/figtree/files/figtree-latin-700-normal.woff2?url'

/** Hashed latin Figtree used for first-paint `<link rel="preload">`. */
export const FIGTREE_PRELOAD_HREFS = [figtreeLatin400, figtreeLatin600, figtreeLatin700] as const

/**
 * Web: Figtree via self-hosted @fontsource.
 * Only first-paint weights — 500/800/900 faux-bold until idle if needed,
 * keeping critical CSS + font bytes off the LCP path.
 */
export function useAppFonts(): [boolean] {
  return [true]
}
