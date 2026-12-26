const listeners = new Set<() => void>()

/** Subscribe to page-scroll ticks so native ViewportMount can reveal nearby children. */
export function subscribeViewportChanged(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Notify mounts after the host ScrollView moves or lays out. */
export function notifyViewportChanged(): void {
  listeners.forEach((listener) => {
    try {
      listener()
    } catch {
      // One bad subscriber cannot block the rest of the page.
    }
  })
}
