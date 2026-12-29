import { useEffect, useRef, useSyncExternalStore } from 'react'
import { Platform } from 'react-native'
import { useGlobalSearchParams, usePathname } from 'one'

type EntryParams = { path: string; params: Record<string, string> }

const readPath = (pathname: string) => normalizeVendorPathname(pathname)

/** Snapshot the vendor query params before the role gate delays the route slot. */
export function useVendorEntryParams(): EntryParams {
  const pathname = usePathname()
  const globalParams = useGlobalSearchParams() as Record<string, string | string[] | undefined>
  const entry = useRef<EntryParams | null>(null)
  if (!entry.current) {
    const params: Record<string, string> = {}
    for (const [key, raw] of Object.entries(globalParams ?? {})) {
      const value = Array.isArray(raw) ? raw[0] : raw
      if (typeof value === 'string' && value && !key.startsWith('__')) params[key] = value
    }
    let path = readPath(pathname)
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location) {
      path = readPath(window.location.pathname)
      new URLSearchParams(window.location.search).forEach((value, key) => {
        params[key] = value
      })
    }
    entry.current = { path, params }
  }
  return entry.current
}

/**
 * The vendor `<Slot />` mounts after the role check, and the router can drop
 * the entry query (`?section=verification`) while it settles. Put it back once.
 */
export function VendorEntryParamsRestore({
  entry,
  setParams,
}: {
  entry: EntryParams
  setParams: (params: Record<string, string>) => void
}) {
  const pathname = usePathname()
  const globalParams = useGlobalSearchParams() as Record<string, string | string[] | undefined>
  const done = useRef(Object.keys(entry.params).length === 0)
  const setParamsRef = useRef(setParams)
  setParamsRef.current = setParams

  useEffect(() => {
    const expiry = setTimeout(() => {
      done.current = true
    }, 4000)
    return () => clearTimeout(expiry)
  }, [])

  useEffect(() => {
    if (done.current) return
    const timer = setTimeout(() => {
      if (done.current) return
      const path = readPath(pathname)
      if (path !== entry.path) return
      done.current = true
      const browser =
        Platform.OS === 'web' && typeof window !== 'undefined' && window.location
          ? new URLSearchParams(window.location.search)
          : null
      const missing: Record<string, string> = {}
      for (const [key, value] of Object.entries(entry.params)) {
        const current = browser ? browser.get(key) : globalParams?.[key]
        if (!current) missing[key] = value
      }
      if (Object.keys(missing).length === 0) return
      try {
        setParamsRef.current(missing)
      } catch {
        // Navigator not ready — the page still renders its default panel.
      }
    }, 30)
    return () => clearTimeout(timer)
  }, [entry, pathname, globalParams])

  return null
}

import {
  normalizeVendorPathname,
  readSectionFromLocation,
  resolveVendorActiveSubId,
  resolveVendorSection,
} from '~/commerce/components/vendor/vendor-nav'

/**
 * Web-only: re-render when `?section=` changes via history API.
 * Must not run on native — RN has no browser History/`popstate`, and calling
 * `window.addEventListener('popstate', …)` throws (`'popstate' is not a function`).
 */
const searchListeners = new Set<() => void>()
let searchPatched = false

function subscribeToBrowserSearch(callback: () => void) {
  if (Platform.OS !== 'web') return () => {}
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
    return () => {}
  }
  if (typeof history === 'undefined' || typeof history.pushState !== 'function') {
    return () => {}
  }

  // One shared patch — nested per-subscriber wrappers leak when unmounted out of order.
  if (!searchPatched) {
    searchPatched = true
    const notify = () => {
      queueMicrotask(() => searchListeners.forEach((listener) => listener()))
    }
    window.addEventListener('popstate', notify)
    for (const method of ['pushState', 'replaceState'] as const) {
      const original = history[method].bind(history)
      history[method] = (...args: Parameters<History['pushState']>) => {
        original(...args)
        notify()
      }
    }
  }

  searchListeners.add(callback)
  return () => {
    searchListeners.delete(callback)
  }
}

/** The `?section=` value the URL currently points at, kept in sync on web. */
function useSectionParam(): string | string[] | undefined | null {
  const globalParams = useGlobalSearchParams() as Record<string, string | string[] | undefined>
  const browserSection = useSyncExternalStore(
    subscribeToBrowserSearch,
    readSectionFromLocation,
    () => null,
  )
  return browserSection ?? globalParams.section
}

/**
 * Active sub-nav id (`orders-issues`, `settings-payments`, …) synced with the
 * URL. Returns `undefined` on pages that don't host `?section=` sub-pages.
 */
export function useVendorActiveSubId(): string | undefined {
  const pathname = usePathname()
  return resolveVendorActiveSubId(pathname, useSectionParam())
}

/**
 * Normalized section id for the current section-hosting page (`all`, `issues`,
 * …), or `null` elsewhere. Used by host screens to pick which panel to render.
 */
export function useVendorSectionId(): string | null {
  const pathname = usePathname()
  return resolveVendorSection(pathname, useSectionParam())?.section ?? null
}
