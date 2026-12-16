import type { PickedImage } from '~/lib/media/pick-image'

const MAX_EDGE = 2048
const WEBP_QUALITY = 0.84
const MIN_BYTES = 512 * 1024

function isSupportedRasterImage(image: PickedImage): boolean {
  const mimeType = image.mimeType.toLowerCase().split(';')[0]
  return ['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)
}

function loadImage(uri: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Could not load image for upload optimization.'))
    img.src = uri
  })
}

function webpFileName(fileName?: string): string {
  const basename = (fileName || 'upload-image').replace(/\.[^/.]+$/, '')
  return `${basename}.webp`
}

/** Re-encode large raster uploads without cropping or flattening transparency. */
export async function optimizeUploadImage(
  image: PickedImage,
  originalByteLength: number,
): Promise<PickedImage> {
  if (typeof document === 'undefined' || !isSupportedRasterImage(image)) return image

  let source: HTMLImageElement
  try {
    source = await loadImage(image.uri)
  } catch (error) {
    console.warn('Skipping image optimization; the selected image could not be decoded.', error)
    return image
  }

  const longestEdge = Math.max(source.naturalWidth, source.naturalHeight, 1)
  if (longestEdge <= MAX_EDGE && originalByteLength <= MIN_BYTES) return image

  const scale = Math.min(1, MAX_EDGE / longestEdge)
  const width = Math.max(1, Math.round(source.naturalWidth * scale))
  const height = Math.max(1, Math.round(source.naturalHeight * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height

  const context = canvas.getContext('2d')
  if (!context) {
    console.warn('Skipping image optimization; canvas is unavailable.')
    return image
  }

  context.drawImage(source, 0, 0, width, height)
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/webp', WEBP_QUALITY),
  )
  if (!blob || blob.type !== 'image/webp') {
    console.warn('Skipping image optimization; WebP encoding is unavailable.')
    return image
  }
  if (originalByteLength > 0 && blob.size >= originalByteLength) return image

  const fileName = webpFileName(image.fileName)
  const file = new File([blob], fileName, { type: 'image/webp' })
  return {
    ...image,
    mimeType: 'image/webp',
    fileName,
    file,
  }
}
