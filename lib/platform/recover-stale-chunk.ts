import { Platform } from 'react-native'

const RELOAD_GUARD_KEY = 'sheconomy:chunk-reload'
const RELOAD_GUARD_MS = 30_000
const RETRY_ATTEMPTS = 3

function canUseBrowserReload(): boolean {
  return (
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    typeof window.location?.reload === 'function' &&
    typeof window.addEventListener === 'function'
  )
}

declare global {
  // eslint-disable-next-line no-var
  var __SHECONOMY_RECOVER_STALE_CHUNK__: ((error?: unknown) => boolean) | undefined
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'string') return error
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message?: unknown }).message ?? '')
  }
  return String(error ?? '')
}

/** True when a deploy left this tab holding chunk URLs that no longer exist. */
export function isStaleChunkError(error: unknown): boolean {
  const message = errorMessage(error)
  return (
    /Failed to fetch dynamically imported module/i.test(message) ||
    /error loading dynamically imported module/i.test(message) ||
    /Importing a module script failed/i.test(message) ||
    /Loading chunk [\w-]+ failed/i.test(message) ||
    /Unable to preload CSS/i.test(message)
  )
}

export function chunkUrlFromError(error: unknown): string | null {
  const message = errorMessage(error)
  const absolute = message.match(/https?:\/\/[^\s)'"]+/)
  if (absolute?.[0]) return absolute[0]
  const rooted = message.match(/\/assets\/[^\s)'"]+/)
  return rooted?.[0] ?? null
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

/**
 * Retry a failed deploy chunk before treating the tab as stale.
 * A transient network miss must not reload the whole app.
 */
export async function retryStaleChunk(error: unknown, attempts = RETRY_ATTEMPTS): Promise<boolean> {
  if (!canUseBrowserReload() || !isStaleChunkError(error)) return false
  const url = chunkUrlFromError(error)
  if (!url) return false

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      await import(/* @vite-ignore */ url)
      return true
    } catch {
      await wait(250 * (attempt + 1))
    }
  }
  return false
}

function readGuard(): number {
  try {
    const raw = sessionStorage.getItem(RELOAD_GUARD_KEY)
    const value = raw ? Number(raw) : 0
    return Number.isFinite(value) ? value : 0
  } catch {
    return 0
  }
}

function writeGuard(at: number): void {
  try {
    sessionStorage.setItem(RELOAD_GUARD_KEY, String(at))
  } catch {
    // Private mode can block sessionStorage; still attempt one reload.
  }
}

/** Drop the reload guard after a healthy paint so the next deploy can recover. */
export function clearStaleChunkReloadGuard(): void {
  if (typeof sessionStorage === 'undefined') return
  try {
    sessionStorage.removeItem(RELOAD_GUARD_KEY)
  } catch {
    // Ignore storage failures.
  }
}

/**
 * Reload once when a tab tries to import a chunk from a previous deploy.
 * Returns true when a reload was started.
 */
export function recoverStaleChunk(error?: unknown): boolean {
  if (!canUseBrowserReload()) return false
  if (error !== undefined && !isStaleChunkError(error)) return false

  const last = readGuard()
  if (last && Date.now() - last < RELOAD_GUARD_MS) return false

  writeGuard(Date.now())
  window.location.reload()
  return true
}

/** Retry the missing chunk, then reload only if the deploy is still unreachable. */
export async function recoverStaleChunkAfterRetry(error?: unknown): Promise<boolean> {
  if (error !== undefined && !isStaleChunkError(error)) return false
  if (error !== undefined && (await retryStaleChunk(error))) return false
  return recoverStaleChunk(error)
}

let installed = false

/** Catch route and lazy-import failures that would otherwise paint a blank tab. */
export function installStaleChunkRecovery(): void {
  if (installed || !canUseBrowserReload()) return
  installed = true
  // Route loaders call this after their own retries. Keep the tab alive until
  // the chunk retry finishes; reload stays the last resort.
  globalThis.__SHECONOMY_RECOVER_STALE_CHUNK__ = (error?: unknown) => {
    void recoverStaleChunkAfterRetry(error)
    return false
  }

  window.addEventListener('vite:preloadError', (event) => {
    const preloadEvent = event as Event & { payload?: unknown }
    const reason = preloadEvent.payload ?? preloadEvent
    // Keep the current page. A later route import retries; reload is last resort.
    event.preventDefault()
    if (isStaleChunkError(reason)) {
      void retryStaleChunk(reason)
    }
  })

  window.addEventListener('unhandledrejection', (event) => {
    if (!isStaleChunkError(event.reason)) return
    event.preventDefault()
    void recoverStaleChunkAfterRetry(event.reason)
  })
}

try {
  installStaleChunkRecovery()
} catch {
  // A missing browser API must not take down native launch.
}
