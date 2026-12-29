import { Platform } from 'react-native'

import { invokeOwnedAssist } from '~/lib/ai/owned-service'

export const BLOCKED_CONTENT_MESSAGE =
  "This can't be posted. Remove sexual content and try again."

type ScreenBody = Blob | File | ArrayBuffer | Uint8Array

type Verdict = {
  verdict?: string
  reasons?: string[]
}

function joinedText(parts: Array<string | null | undefined>): string {
  return parts
    .map((part) => (typeof part === 'string' ? part.trim() : ''))
    .filter(Boolean)
    .join('\n')
    .trim()
}

const SEXUAL_REASON = /sex|nsfw|porn|nud|explicit|adult|erotic|csam|minor/i

/**
 * Only sexual content is a hard block — it is the only thing the member is told to fix.
 * Spam, link, or promotion verdicts (e.g. a YouTube or shop link) must not stop a post.
 */
export function isHardReject(result: Verdict | null | undefined): boolean {
  if (!result || result.verdict !== 'rejected') return false
  const reasons = (result.reasons || []).map(String)
  return reasons.some((reason) => SEXUAL_REASON.test(reason))
}

/** Saving a message or post must not hang on a slow moderation service. */
export const TEXT_CHECK_BUDGET_MS = 3_500
const TEXT_CHECK_BACKOFF_MS = 60_000
/** Emoji, numbers, and punctuation alone carry nothing to screen. */
const LETTER = /\p{L}/u
let textCheckPausedUntil = 0

export function resetTextCheckBackoff() {
  textCheckPausedUntil = 0
}

/** Returns the member-facing block message, or null when the text can be saved. */
export async function blockedContentMessage(
  parts: string | Array<string | null | undefined>,
): Promise<string | null> {
  const text = (Array.isArray(parts) ? joinedText(parts) : parts.trim()).slice(0, 4000)
  if (!text || !LETTER.test(text)) return null
  if (Date.now() < textCheckPausedUntil) return null
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const result = await Promise.race([
      invokeOwnedAssist<Verdict>({
        action: 'moderate_text',
        product: 'account',
        message: text,
      }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), TEXT_CHECK_BUDGET_MS)
      }),
    ])
    if (!result) return null
    if (isHardReject(result)) return BLOCKED_CONTENT_MESSAGE
    return null
  } catch {
    // Missed check → allow. Blocking on outages caused false "sexual content" errors.
    textCheckPausedUntil = Date.now() + TEXT_CHECK_BACKOFF_MS
    return null
  } finally {
    if (timer) clearTimeout(timer)
  }
}

async function screenWithLocalClassifier(body: ScreenBody): Promise<'approved' | 'rejected' | null> {
  if (Platform.OS !== 'web' || typeof Blob === 'undefined' || !(body instanceof Blob)) return null
  try {
    const { nsfwImageModerator } = await import('~/lib/nsfwjs/listing-image-moderator')
    const result = await nsfwImageModerator.analyze(body)
    if (result.verdict === 'approved') return 'approved'
    if (result.reasons.includes('moderation_unavailable')) return null
    return 'rejected'
  } catch {
    return null
  }
}

/**
 * Returns the member-facing block message, or null when the file can be uploaded.
 * Video cannot be checked frame by frame, so a video is allowed.
 * Files that are not images (documents, for example) are left unchanged.
 *
 * Hard gate is on-device NSFWJS on web (porn/hentai only — not "sexy" alone).
 * Native uploads fail open: server vision false-positives on clothed portraits
 * were blocking profile, chat, and post photos across the app.
 */
export async function blockedImageMessage(input: {
  mimeType?: string | null
  body?: ScreenBody | null
}): Promise<string | null> {
  const mime = (input.mimeType || 'image/jpeg').toLowerCase()
  if (!mime.startsWith('image/')) return null
  if (!input.body) return null

  const local = await screenWithLocalClassifier(input.body)
  if (local === 'rejected') return BLOCKED_CONTENT_MESSAGE
  return null
}
