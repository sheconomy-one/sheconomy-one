import { afterEach, describe, expect, it, vi } from 'vitest'

import { optimizeUploadImage } from '~/lib/media/optimize-upload-image'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('optimizeUploadImage', () => {
  it('leaves GIFs and non-image uploads unchanged', async () => {
    vi.stubGlobal('document', { createElement: vi.fn() })

    const gif = { uri: 'blob:gif', mimeType: 'image/gif', fileName: 'animation.gif' }
    const video = { uri: 'blob:video', mimeType: 'video/mp4', fileName: 'clip.mp4' }

    await expect(optimizeUploadImage(gif, 2_000_000)).resolves.toBe(gif)
    await expect(optimizeUploadImage(video, 2_000_000)).resolves.toBe(video)
  })

  it('downscales large raster images and returns a smaller WebP upload', async () => {
    const compressedBlob = new Blob(['compressed'], { type: 'image/webp' })
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => ({ drawImage: vi.fn() }),
      toBlob: (callback: BlobCallback) => callback(compressedBlob),
    }

    class MockImage {
      naturalWidth = 4096
      naturalHeight = 2048
      onload: (() => void) | null = null
      onerror: ((error: Error) => void) | null = null

      set src(_uri: string) {
        this.onload?.()
      }
    }

    vi.stubGlobal('Image', MockImage)
    vi.stubGlobal('File', class extends Blob {
      constructor(parts: BlobPart[], name: string, options?: FilePropertyBag) {
        super(parts, options)
        this.name = name
      }

      name: string
    })
    vi.stubGlobal('document', { createElement: () => canvas })

    const result = await optimizeUploadImage(
      { uri: 'blob:photo', mimeType: 'image/jpeg', fileName: 'product.jpg' },
      1_000_000,
    )

    expect(canvas.width).toBe(2048)
    expect(canvas.height).toBe(1024)
    expect(result.mimeType).toBe('image/webp')
    expect(result.fileName).toBe('product.webp')
    expect(result.file?.type).toBe('image/webp')
    expect(result.file?.size).toBeLessThan(1_000_000)
  })
})
