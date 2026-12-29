/**
 * Direct-to-S3 media upload (CloudFront delivery).
 * 1) Ask edge function `media-upload-url` for a presigned PUT
 * 2) PUT bytes to S3
 * When that path is unavailable, the bytes go through Supabase Storage and are
 * mirrored to S3 before the upload reports success.
 */

import { Platform } from 'react-native'

import { compressUploadImage } from '~/lib/media/compress-upload-image'
import { toCdnPublicUrl } from '~/lib/media/cdn-url'
import { mirrorStorageObjectToCdn } from '~/lib/media/mirror-storage-cdn'
import { bytesFromUploadBlob, toUploadBytes } from '~/lib/media/upload-bytes'
import { supabase } from '~/lib/supabase/client'
import { supabaseConfig } from '~/lib/supabase/env'
import type { UploadProgressHandler } from '~/lib/supabase/storage-upload-progress'
import { toUserFacingError } from '~/lib/errors/user-facing'

const NATIVE_UPLOAD_TIMEOUT_MS = 120_000

export type S3DirectUploadResult = {
  path: string
  publicUrl: string
}

type PresignResponse = {
  ok?: boolean
  uploadUrl?: string
  publicUrl?: string
  cloudfront?: string
  path?: string
  error?: string
}

async function requestPresignedPut(
  bucket: string,
  path: string,
  contentType: string,
): Promise<{ uploadUrl: string; publicUrl: string; path: string }> {
  const { data, error } = await supabase.functions.invoke('media-upload-url', {
    body: { bucket, path, contentType },
  })
  if (error) {
    throw Object.assign(new Error(error.message || 'Could not prepare upload.'), {
      context: (error as { context?: unknown }).context,
    })
  }
  const payload = (data ?? {}) as PresignResponse
  if (!payload.uploadUrl) {
    throw new Error(payload.error || 'Upload URL missing from server.')
  }
  const publicUrl =
    payload.publicUrl ||
    payload.cloudfront ||
    toCdnPublicUrl(bucket, path)
  return {
    uploadUrl: payload.uploadUrl,
    publicUrl,
    path: payload.path || path,
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (err) => {
        clearTimeout(timer)
        reject(err)
      },
    )
  })
}

async function putToS3(
  uploadUrl: string,
  body: Blob | ArrayBuffer | Uint8Array,
  contentType: string,
  onProgress?: UploadProgressHandler,
): Promise<void> {
  // Web: XHR for upload progress.
  if (Platform.OS === 'web' && typeof XMLHttpRequest !== 'undefined') {
    const blob =
      body instanceof Blob
        ? body
        : new Blob([body instanceof Uint8Array ? body : new Uint8Array(body)], {
            type: contentType,
          })

    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest()
      xhr.open('PUT', uploadUrl)
      xhr.setRequestHeader('Content-Type', contentType)
      xhr.upload.onprogress = (event) => {
        if (!event.lengthComputable) return
        onProgress?.(Math.round((event.loaded / event.total) * 100))
      }
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          onProgress?.(100)
          resolve()
          return
        }
        reject(new Error(xhr.responseText || `Upload failed (${xhr.status})`))
      }
      xhr.onerror = () => reject(new Error('Upload failed'))
      xhr.ontimeout = () => reject(new Error('Upload timed out. Check your connection and try again.'))
      xhr.timeout = NATIVE_UPLOAD_TIMEOUT_MS
      xhr.send(blob)
    })
    return
  }

  // Native: fetch PUT (no byte progress).
  onProgress?.(0)
  const payload =
    body instanceof Blob
      ? body
      : body instanceof Uint8Array
        ? body
        : new Uint8Array(body)

  const res = await withTimeout(
    fetch(uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': contentType },
      body: payload as BodyInit,
    }),
    NATIVE_UPLOAD_TIMEOUT_MS,
    'Upload timed out. Check your connection and try again.',
  )
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(text.slice(0, 200) || `Upload failed (${res.status})`)
  }
  onProgress?.(100)
}

/** Skip the presigned path for the rest of the session once it is known to be down. */
let directUploadUnavailable = false

function presignStatus(error: unknown): number | null {
  const context = (error as { context?: { status?: number } } | null)?.context
  return typeof context?.status === 'number' ? context.status : null
}

export function storageObjectUploadUrl(bucket: string, path: string): string {
  const encoded = path
    .replace(/^\/+/, '')
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/')
  return `${supabaseConfig.url}/storage/v1/object/${encodeURIComponent(bucket)}/${encoded}`
}

async function putToStorage(
  bucket: string,
  path: string,
  body: Blob | ArrayBuffer | Uint8Array,
  contentType: string,
  onProgress?: UploadProgressHandler,
): Promise<void> {
  if (Platform.OS === 'web' && typeof XMLHttpRequest !== 'undefined') {
    const {
      data: { session },
    } = await supabase.auth.getSession()
    const token = session?.access_token
    if (!token) throw new Error('Not signed in')
    const blob =
      body instanceof Blob
        ? body
        : new Blob([body instanceof Uint8Array ? (body as Uint8Array<ArrayBuffer>) : body], {
            type: contentType,
          })
    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest()
      xhr.open('POST', storageObjectUploadUrl(bucket, path))
      xhr.setRequestHeader('Authorization', `Bearer ${token}`)
      xhr.setRequestHeader('apikey', supabaseConfig.anonKey)
      xhr.setRequestHeader('Content-Type', contentType)
      xhr.setRequestHeader('x-upsert', STORAGE_FIRST_BUCKETS.has(bucket) ? 'false' : 'true')
      xhr.setRequestHeader('cache-control', '3600')
      xhr.upload.onprogress = (event) => {
        if (!event.lengthComputable) return
        onProgress?.(Math.round((event.loaded / event.total) * 90))
      }
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) resolve()
        else reject(new Error(xhr.responseText || `Upload failed (${xhr.status})`))
      }
      xhr.onerror = () => reject(new Error('Upload failed'))
      xhr.ontimeout = () => reject(new Error('Upload timed out. Check your connection and try again.'))
      xhr.timeout = NATIVE_UPLOAD_TIMEOUT_MS
      xhr.send(blob)
    })
    return
  }

  const bytes = await toUploadBytes(body)
  if (bytes.byteLength <= 0) throw new Error('Image data is empty.')
  const { error } = await withTimeout(
    supabase.storage.from(bucket).upload(path, bytes, {
      contentType,
      upsert: !STORAGE_FIRST_BUCKETS.has(bucket),
      cacheControl: '3600',
    }),
    NATIVE_UPLOAD_TIMEOUT_MS,
    'Upload timed out. Check your connection and try again.',
  )
  if (error) throw new Error(error.message || 'Upload failed.')
  onProgress?.(90)
}

/**
 * Payout verification downloads KYC files from Supabase Storage, so these are
 * written there first and copied to the CDN for viewing.
 */
const STORAGE_FIRST_BUCKETS = new Set(['shop-kyc-documents', 'shop-gst-documents'])

async function uploadThroughStorage(
  bucket: string,
  path: string,
  body: Blob | ArrayBuffer | Uint8Array,
  contentType: string,
  onProgress?: UploadProgressHandler,
): Promise<S3DirectUploadResult> {
  await putToStorage(bucket, path, body, contentType, onProgress)
  try {
    await withTimeout(
      mirrorStorageObjectToCdn(bucket, path),
      NATIVE_UPLOAD_TIMEOUT_MS,
      'Upload timed out. Check your connection and try again.',
    )
  } catch (error) {
    if (!STORAGE_FIRST_BUCKETS.has(bucket)) throw error
  }
  onProgress?.(100)
  return { path, publicUrl: toCdnPublicUrl(bucket, path) }
}

/** Upload bytes to S3; returns CloudFront public URL. */
export async function uploadDirectToS3(opts: {
  bucket: string
  path: string
  body: Blob | ArrayBuffer | Uint8Array
  contentType: string
  onProgress?: UploadProgressHandler
}): Promise<{ data: S3DirectUploadResult | null; error: string | null }> {
  // Bind locally so a production minify cannot drop `opts.` and throw
  // `onProgress is not defined` before the upload starts.
  const reportProgress = opts.onProgress
  try {
    reportProgress?.(0)
    const body = bytesFromUploadBlob(opts.body) ?? opts.body
    const compressed = STORAGE_FIRST_BUCKETS.has(opts.bucket)
      ? { body, contentType: opts.contentType }
      : await compressUploadImage(body, opts.contentType)
    if (!directUploadUnavailable && !STORAGE_FIRST_BUCKETS.has(opts.bucket)) {
      try {
        const signed = await requestPresignedPut(opts.bucket, opts.path, compressed.contentType)
        const payload =
          Platform.OS === 'web' ? compressed.body : await toUploadBytes(compressed.body)
        await putToS3(signed.uploadUrl, payload, compressed.contentType, reportProgress)
        return {
          data: { path: signed.path, publicUrl: signed.publicUrl },
          error: null,
        }
      } catch (error) {
        const status = presignStatus(error)
        // 400/403 are specific to this object; anything else means the direct path is down.
        if (status !== 400 && status !== 403) directUploadUnavailable = true
      }
    }
    const data = await uploadThroughStorage(
      opts.bucket,
      opts.path,
      compressed.body,
      compressed.contentType,
      reportProgress,
    )
    return { data, error: null }
  } catch (error) {
    reportProgress?.(0)
    return {
      data: null,
      error: toUserFacingError(error, 'Upload failed.'),
    }
  }
}

/** Presign only — for streaming uploads (e.g. expo-file-system uploadAsync). */
export async function getDirectS3UploadTarget(
  bucket: string,
  path: string,
  contentType: string,
): Promise<{ uploadUrl: string; publicUrl: string; path: string; error: string | null }> {
  try {
    const signed = await requestPresignedPut(bucket, path, contentType)
    return { ...signed, error: null }
  } catch (error) {
    return {
      uploadUrl: '',
      publicUrl: '',
      path,
      error: toUserFacingError(error, 'Could not prepare upload.'),
    }
  }
}
