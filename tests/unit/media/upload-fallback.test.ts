import { beforeEach, describe, expect, it, vi } from 'vitest'

const invoke = vi.fn()
const upload = vi.fn()

vi.mock('~/lib/supabase/client', () => ({
  supabase: {
    functions: { invoke: (...args: unknown[]) => invoke(...args) },
    storage: { from: () => ({ upload: (...args: unknown[]) => upload(...args) }) },
    auth: { getSession: async () => ({ data: { session: null } }) },
  },
}))
vi.mock('~/lib/media/compress-upload-image', () => ({
  compressUploadImage: async (body: unknown, contentType: string) => ({ body, contentType }),
}))

import { uploadDirectToS3 } from '~/lib/media/s3-direct-upload'

describe('upload fallback', () => {
  beforeEach(() => {
    invoke.mockReset()
    upload.mockReset()
  })

  it('mirrors to CloudFront when the direct upload endpoint is missing', async () => {
    vi.stubGlobal('XMLHttpRequest', undefined)
    invoke.mockImplementation(async (name: string) =>
      name === 'media-upload-url'
        ? { data: null, error: { message: 'not found', context: { status: 404 } } }
        : { data: { ok: true }, error: null },
    )
    upload.mockResolvedValue({ error: null })

    const result = await uploadDirectToS3({
      bucket: 'profile-avatars',
      path: 'u1/avatar-1.jpg',
      body: new Uint8Array([1, 2, 3]).buffer,
      contentType: 'image/jpeg',
    })

    expect(result.error).toBeNull()
    expect(result.data?.publicUrl).toBe(
      'https://dfasp73o8frrg.cloudfront.net/profile-avatars/u1/avatar-1.jpg',
    )
    expect(upload).toHaveBeenCalledTimes(1)
    expect(invoke).toHaveBeenCalledWith('mirror-storage-object', {
      body: { bucket: 'profile-avatars', path: 'u1/avatar-1.jpg' },
    })
    vi.unstubAllGlobals()
  })

  it('keeps a KYC file when the CDN mirror rejects the bucket', async () => {
    vi.stubGlobal('XMLHttpRequest', undefined)
    invoke.mockImplementation(async (name: string) =>
      name === 'media-upload-url'
        ? { data: null, error: { message: 'not found', context: { status: 404 } } }
        : {
            data: { ok: false, error: 'Bucket not allowlisted for CDN mirror: shop-kyc-documents' },
            error: {
              message: 'Edge Function returned a non-2xx status code',
              context: { status: 400 },
            },
          },
    )
    upload.mockResolvedValue({ error: null })

    const result = await uploadDirectToS3({
      bucket: 'shop-kyc-documents',
      path: 'u1/shops/s1/kyc/pan.pdf',
      body: new Uint8Array([1, 2, 3]).buffer,
      contentType: 'application/pdf',
    })

    expect(result.error).toBeNull()
    expect(result.data?.path).toBe('u1/shops/s1/kyc/pan.pdf')
    expect(upload).toHaveBeenCalledTimes(1)
    vi.unstubAllGlobals()
  })

  it('reports failure when the CloudFront copy cannot be made', async () => {
    vi.stubGlobal('XMLHttpRequest', undefined)
    invoke.mockResolvedValue({ data: null, error: { message: 'mirror down' } })
    const result = await uploadDirectToS3({
      bucket: 'profile-avatars',
      path: 'u1/avatar-2.jpg',
      body: new Uint8Array([1, 2, 3]).buffer,
      contentType: 'image/jpeg',
    })
    expect(result.data).toBeNull()
    expect(result.error).toBeTruthy()
    vi.unstubAllGlobals()
  })

  it('reports progress through the caller callback', async () => {
    vi.stubGlobal('XMLHttpRequest', undefined)
    invoke.mockImplementation(async (name: string) =>
      name === 'media-upload-url'
        ? { data: null, error: { message: 'not found', context: { status: 404 } } }
        : { data: { ok: true }, error: null },
    )
    upload.mockResolvedValue({ error: null })
    const onProgress = vi.fn()

    const result = await uploadDirectToS3({
      bucket: 'post-images',
      path: 'u1/posts/a.jpg',
      body: new Uint8Array([1, 2, 3]).buffer,
      contentType: 'image/jpeg',
      onProgress,
    })

    expect(result.error).toBeNull()
    expect(onProgress).toHaveBeenCalled()
    vi.unstubAllGlobals()
  })
})
