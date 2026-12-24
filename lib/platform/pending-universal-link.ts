import AsyncStorage from '@react-native-async-storage/async-storage'

const PENDING_UNIVERSAL_LINK_KEY = '@sheconomy/pending-universal-link/v1'
/** A reload or cold start right after a shared link should still open that link. */
export const PENDING_UNIVERSAL_LINK_TTL_MS = 2 * 60 * 1000

type PendingUniversalLink = {
  path: string
  savedAt: number
}

export async function rememberUniversalLink(path: string): Promise<void> {
  const trimmed = path.trim()
  if (!trimmed || trimmed === '/') return
  const value: PendingUniversalLink = { path: trimmed, savedAt: Date.now() }
  try {
    await AsyncStorage.setItem(PENDING_UNIVERSAL_LINK_KEY, JSON.stringify(value))
  } catch {
    // Best effort — the live Linking URL still routes when the OS provides it.
  }
}

async function readPending(now: number): Promise<string | null> {
  const raw = await AsyncStorage.getItem(PENDING_UNIVERSAL_LINK_KEY)
  if (!raw) return null
  const parsed = JSON.parse(raw) as PendingUniversalLink
  if (!parsed?.path || typeof parsed.savedAt !== 'number') return null
  if (now - parsed.savedAt > PENDING_UNIVERSAL_LINK_TTL_MS) return null
  return parsed.path
}

export async function peekPendingUniversalLink(now = Date.now()): Promise<string | null> {
  try {
    return await readPending(now)
  } catch {
    return null
  }
}

export async function takePendingUniversalLink(now = Date.now()): Promise<string | null> {
  try {
    const path = await readPending(now)
    await AsyncStorage.removeItem(PENDING_UNIVERSAL_LINK_KEY)
    return path
  } catch {
    return null
  }
}

export async function clearPendingUniversalLink(): Promise<void> {
  try {
    await AsyncStorage.removeItem(PENDING_UNIVERSAL_LINK_KEY)
  } catch {
    // ignore
  }
}
