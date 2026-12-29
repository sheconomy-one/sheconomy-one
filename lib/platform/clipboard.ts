import { Platform, Share } from 'react-native'

/** Fallback for browsers or embedded webviews without the async Clipboard API. */
function copyWithTextarea(text: string): boolean {
  const active = document.activeElement as HTMLElement | null
  const field = document.createElement('textarea')
  field.value = text
  field.setAttribute('readonly', '')
  field.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px;'
  document.body.appendChild(field)
  try {
    field.select()
    field.setSelectionRange(0, text.length)
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    field.remove()
    active?.focus?.({ preventScroll: true })
  }
}

export async function copyToClipboard(text: string): Promise<boolean> {
  if (!text) return false

  try {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      try {
        await navigator.clipboard.writeText(text)
        return true
      } catch {
        if (copyWithTextarea(text)) return true
      }
    }

    if (Platform.OS !== 'web') {
      const Clipboard = await import('expo-clipboard')
      await Clipboard.setStringAsync(text)
      return true
    }

    await Share.share({ message: text })
    return true
  } catch {
    try {
      await Share.share({ message: text })
      return true
    } catch {
      return false
    }
  }
}

/** Read clipboard text on web + native (expo-clipboard). */
export async function readFromClipboard(): Promise<string | null> {
  try {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
      const text = await navigator.clipboard.readText()
      return text?.trim() ? text.trim() : null
    }

    const Clipboard = await import('expo-clipboard')
    const text = await Clipboard.getStringAsync()
    return text?.trim() ? text.trim() : null
  } catch {
    return null
  }
}
