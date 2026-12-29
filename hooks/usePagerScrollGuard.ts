import { useMemo, useRef } from 'react'

/**
 * Ignores the intermediate offsets a pager reports while it animates to a
 * programmatic page, so the active index does not flicker on the way there.
 */
export function usePagerScrollGuard() {
  const target = useRef<{ offset: number; until: number } | null>(null)

  return useMemo(
    () => ({
      begin(offset: number) {
        target.current = { offset, until: Date.now() + 1000 }
      },
      release() {
        target.current = null
      },
      /** True while `offset` belongs to a programmatic transition. */
      isTransitioning(offset: number) {
        const pending = target.current
        if (!pending) return false
        if (Date.now() >= pending.until) {
          target.current = null
          return false
        }
        if (Math.abs(offset - pending.offset) < 2) target.current = null
        return true
      },
    }),
    [],
  )
}
