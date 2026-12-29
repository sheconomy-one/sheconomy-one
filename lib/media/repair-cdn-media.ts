import { isPublicCdnBucket, storageObjectFromUrl, toCdnPublicUrl } from '~/lib/media/cdn-url'
import { mirrorStorageObjectToCdn } from '~/lib/media/mirror-storage-cdn'
import { supabaseConfig } from '~/lib/supabase/env'

const checked = new Map<string, Promise<boolean>>()

/**
 * Older clients stored uploads only in Supabase Storage, so the CloudFront copy
 * is missing. Copy the member's own object across when that happens.
 * Resolves true when a missing copy was restored.
 */
export function repairMissingCdnMedia(
  userId: string,
  url: string | null | undefined,
): Promise<boolean> {
  const object = storageObjectFromUrl(url, supabaseConfig.url)
  if (!object || !isPublicCdnBucket(object.bucket)) return Promise.resolve(false)
  if (!object.objectPath.startsWith(`${userId}/`)) return Promise.resolve(false)

  const cdn = toCdnPublicUrl(object.bucket, object.objectPath)
  const running = checked.get(cdn)
  if (running) return running

  const task = (async () => {
    try {
      const res = await fetch(cdn, { method: 'HEAD' })
      if (res.status !== 403 && res.status !== 404) return false
      await mirrorStorageObjectToCdn(object.bucket, object.objectPath)
      return true
    } catch {
      return false
    }
  })()
  checked.set(cdn, task)
  return task
}
