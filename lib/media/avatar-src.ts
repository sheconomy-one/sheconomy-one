import { normalizePublicMediaUrl } from '~/lib/media/cdn-url'
import { originalUrlFromOptimized, withDisplayImageSize } from '~/lib/media/display-image-url'

/** Trim / reject empty & non-loadable junk so we never mount a broken image. */
export function normalizeAvatarSrc(src?: string | null): string | undefined {
  if (typeof src !== 'string') return undefined
  const trimmed = src.trim()
  if (!trimmed) return undefined
  // Remote URLs, picker previews, and common native photo-library schemes.
  if (/^https?:\/\//i.test(trimmed)) {
    return normalizePublicMediaUrl(trimmed) || trimmed
  }
  if (
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('file:') ||
    trimmed.startsWith('ph://') ||
    trimmed.startsWith('assets-library://') ||
    trimmed.startsWith('content://') ||
    trimmed.startsWith('/')
  ) {
    return trimmed
  }
  return undefined
}

/** Stored profile photos must be remote; a saved device path cannot load elsewhere. */
export function normalizeStoredAvatarSrc(src?: string | null): string | undefined {
  if (typeof src !== 'string' || !/^https?:\/\//i.test(src.trim())) return undefined
  return normalizeAvatarSrc(src)
}

/** Resized avatar first, then the original photo if the resize fails. */
export function avatarSrcCandidates(src: string | null | undefined, px: number): string[] {
  const normalized = normalizeAvatarSrc(src)
  if (!normalized) return []
  const display = withDisplayImageSize(normalized, px * 2) || normalized
  const original = originalUrlFromOptimized(display)
  if (original && original !== display) return [display, original]
  return [display]
}
