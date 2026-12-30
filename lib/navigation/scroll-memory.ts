const memory = new Map<string, number>()
const STORAGE_PREFIX = 'sheconomy:scroll:'

function storageKey(path: string): string {
  return `${STORAGE_PREFIX}${path || '/'}`
}

/** Remember the last in-page offset so a remounted tab does not jump to the top. */
export function rememberScroll(path: string, y: number): void {
  const key = path || '/'
  const next = Number.isFinite(y) ? Math.max(0, y) : 0
  memory.set(key, next)
  if (typeof sessionStorage === 'undefined') return
  try {
    sessionStorage.setItem(storageKey(key), String(next))
  } catch {
    // Private mode can block sessionStorage.
  }
}

export function recallScroll(path: string): number {
  const key = path || '/'
  const cached = memory.get(key)
  if (cached != null) return cached
  if (typeof sessionStorage === 'undefined') return 0
  try {
    const raw = sessionStorage.getItem(storageKey(key))
    const value = raw ? Number(raw) : 0
    return Number.isFinite(value) ? Math.max(0, value) : 0
  } catch {
    return 0
  }
}

export function clearScrollMemory(path?: string): void {
  if (path) {
    memory.delete(path)
    if (typeof sessionStorage === 'undefined') return
    try {
      sessionStorage.removeItem(storageKey(path))
    } catch {
      // Ignore storage failures.
    }
    return
  }
  memory.clear()
  if (typeof sessionStorage === 'undefined') return
  try {
    const keys: string[] = []
    for (let i = 0; i < sessionStorage.length; i += 1) {
      const key = sessionStorage.key(i)
      if (key?.startsWith(STORAGE_PREFIX)) keys.push(key)
    }
    for (const key of keys) sessionStorage.removeItem(key)
  } catch {
    // Ignore storage failures.
  }
}
