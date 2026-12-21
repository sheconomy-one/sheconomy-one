/**
 * Older security_alert rows stored raw UTC timestamps and "Unknown device".
 * Rewrite those strings at display time so the notifications list and in-app
 * toasts stay readable even before historical rows are rewritten.
 */
const RAW_SECURITY_ALERT =
  /^We detected a login from a new device:\s*(.*?)\s+at\s+(\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:[+-]\d{2}(?::?\d{2})?|Z)?)\s*$/i

function formatLoginTime(value: string): string {
  const normalized = value
    .trim()
    .replace(' ', 'T')
    .replace(/(\.\d{3})\d+/, '$1')
    .replace(/([+-]\d{2})$/, '$1:00')
  const parsed = new Date(normalized)
  if (Number.isNaN(parsed.getTime())) return value
  return parsed.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function formatSecurityAlertMessage(
  message?: string | null,
  type?: string | null,
): string | null {
  const text = message?.trim() || null
  if (!text) return null
  if (type && type !== 'security_alert' && !RAW_SECURITY_ALERT.test(text)) return text

  const match = text.match(RAW_SECURITY_ALERT)
  if (!match) return text

  const rawDevice = (match[1] ?? '').replace(/\s+/g, ' ').trim()
  const device =
    !rawDevice || /^unknown device$/i.test(rawDevice) ? 'a new device' : rawDevice
  return `We noticed a sign-in from ${device} at ${formatLoginTime(match[2] ?? '')}. If this wasn't you, review your sessions.`
}
