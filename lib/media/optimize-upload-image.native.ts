import * as ImageManipulator from 'expo-image-manipulator'

import type { PickedImage } from '~/lib/media/pick-image'
import { getImageSize } from '~/lib/media/crop-image'

const MAX_EDGE = 2048
const WEBP_QUALITY = 0.84
const MIN_BYTES = 512 * 1024

function isSupportedRasterImage(image: PickedImage): boolean {
  const mimeType = image.mimeType.toLowerCase().split(';')[0]
  return ['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)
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
  if (!isSupportedRasterImage(image)) return image

  const { width: sourceWidth, height: sourceHeight } = await getImageSize(image.uri)
  const longestEdge = Math.max(sourceWidth, sourceHeight, 1)
  if (longestEdge <= MAX_EDGE && originalByteLength <= MIN_BYTES) return image

  const scale = Math.min(1, MAX_EDGE / longestEdge)
  const width = Math.max(1, Math.round(sourceWidth * scale))
  const height = Math.max(1, Math.round(sourceHeight * scale))
  const result = await ImageManipulator.manipulateAsync(
    image.uri,
    [{ resize: { width, height } }],
    {
      compress: WEBP_QUALITY,
      format: ImageManipulator.SaveFormat.WEBP,
    },
  )

  return {
    ...image,
    uri: result.uri,
    mimeType: 'image/webp',
    fileName: webpFileName(image.fileName),
    file: undefined,
  }
}
