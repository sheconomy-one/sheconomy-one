const memory = new Map<string, unknown>()

/** Last successful in-memory snapshot for a screen that remounts on tab switch. */
export function peekScreenMemory<T>(key: string): T | null {
  return (memory.get(key) as T | undefined) ?? null
}

export function writeScreenMemory<T>(key: string, value: T): void {
  memory.set(key, value)
}

export function clearScreenMemory(key?: string): void {
  if (key) memory.delete(key)
  else memory.clear()
}
