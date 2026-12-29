/** Chat heartbeats every 45s; older flags were left behind by closed apps. */
export const PRESENCE_STALE_MS = 3 * 60_000

export function isPresenceOnline(
  isOnline: boolean | null | undefined,
  lastSeen: string | null | undefined,
  now = Date.now(),
): boolean {
  if (!isOnline || !lastSeen) return false
  const seen = Date.parse(lastSeen)
  return Number.isFinite(seen) && now - seen < PRESENCE_STALE_MS
}
