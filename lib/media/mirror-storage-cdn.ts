import { isPublicCdnBucket } from '~/lib/media/cdn-url'
import { supabase } from '~/lib/supabase/client'

/**
 * Copy a Supabase Storage object to S3 so CloudFront can serve it.
 * Resolves only once the copy is in place.
 */
export async function mirrorStorageObjectToCdn(bucket: string, path: string): Promise<void> {
  const cleanBucket = bucket.replace(/^\/+|\/+$/g, '')
  const cleanPath = path.replace(/^\/+/, '')
  if (!cleanBucket || !cleanPath || !isPublicCdnBucket(cleanBucket)) {
    throw new Error('This file cannot be published.')
  }

  let lastError = 'Could not finish upload.'
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const { data, error } = await supabase.functions.invoke('mirror-storage-object', {
      body: { bucket: cleanBucket, path: cleanPath },
    })
    const payload = (data ?? {}) as { ok?: boolean; error?: string }
    if (!error && payload.ok) return
    lastError = payload.error || error?.message || lastError
  }
  throw new Error(lastError)
}

export function scheduleStorageCdnMirror(bucket: string, path: string): void {
  void mirrorStorageObjectToCdn(bucket, path).catch(() => {
    // Non-blocking callers ignore failures.
  })
}
