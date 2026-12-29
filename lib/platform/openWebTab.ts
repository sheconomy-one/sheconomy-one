/**
 * Open a new browser tab without giving it access to this window.
 * `window.open` with `noopener` always returns null, which read as a failure.
 */
export function openWebTab(url: string): boolean {
  if (typeof window === 'undefined') return false
  if (/^(mailto|tel|sms):/i.test(url)) {
    const anchor = document.createElement('a')
    anchor.href = url
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    return true
  }
  const opened = window.open(url, '_blank')
  if (!opened) return false
  try {
    opened.opener = null
  } catch {
    // Cross-origin windows may refuse the assignment.
  }
  return true
}
