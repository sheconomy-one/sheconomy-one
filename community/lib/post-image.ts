import { listingImageDraftToDataUrl } from '~/commerce/lib/listing-image-data-url'
import { fitImageForPostCard } from '~/lib/media/fit-post-image'
import type { PickedImage } from '~/lib/media/pick-image'
import { isNativeRuntime } from '~/lib/platform/capabilities'

/** Convert an attached create-post photo into a vision-safe data URL. */
export async function postPhotoToDataUrl(photo: PickedImage): Promise<string> {
  return listingImageDraftToDataUrl({
    image_url: photo.uri,
    blob: photo.file,
  })
}

export async function postPhotosToDataUrls(photos: PickedImage[], limit = 2): Promise<string[]> {
  const urls: string[] = []
  for (const photo of photos.slice(0, limit)) {
    try {
      const dataUrl = await postPhotoToDataUrl(photo)
      if (dataUrl.startsWith('data:image/')) urls.push(dataUrl)
    } catch {
      // Skip unreadable photos; SHErpa can still draft from remaining ones.
    }
  }
  return urls
}

function bytesFromBase64(data: string): Uint8Array {
  if (typeof atob === 'function') {
    const binary = atob(data)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
    return bytes
  }
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
  const clean = data.replace(/[^A-Za-z0-9+/=]/g, '')
  const bytes: number[] = []
  for (let i = 0; i < clean.length; i += 4) {
    const a = chars.indexOf(clean[i] ?? 'A')
    const b = chars.indexOf(clean[i + 1] ?? 'A')
    const c = chars.indexOf(clean[i + 2] ?? 'A')
    const d = chars.indexOf(clean[i + 3] ?? 'A')
    bytes.push((a << 2) | (b >> 4))
    if (clean[i + 2] && clean[i + 2] !== '=') bytes.push(((b & 15) << 4) | (c >> 2))
    if (clean[i + 3] && clean[i + 3] !== '=') bytes.push(((c & 3) << 6) | d)
  }
  return Uint8Array.from(bytes)
}

/** Turn a generated data URL into a create-post photo the composer can attach. */
export async function dataUrlToPostPhoto(
  dataUrl: string,
  fileName = 'sherpa-post.jpg',
): Promise<PickedImage> {
  const match = /^data:([^;]+);base64,(.+)$/i.exec(dataUrl.trim())
  if (!match) throw new Error('SHERPA did not return a usable image.')
  const mimeType = match[1] || 'image/jpeg'

  if (isNativeRuntime()) {
    // Native cannot build a Blob from raw bytes, so stage the image as a file.
    const FileSystem = await import('expo-file-system/legacy')
    const ext = mimeType.split('/')[1]?.replace('jpeg', 'jpg') || 'jpg'
    const uri = `${FileSystem.cacheDirectory}sherpa-post-${Date.now()}.${ext}`
    await FileSystem.writeAsStringAsync(uri, match[2], { encoding: FileSystem.EncodingType.Base64 })
    return fitImageForPostCard({ uri, mimeType, fileName })
  }

  if (typeof Blob !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    const blob = new Blob([bytesFromBase64(match[2])], { type: mimeType })
    const file =
      typeof File !== 'undefined' ? new File([blob], fileName, { type: mimeType }) : undefined
    return fitImageForPostCard({
      uri: URL.createObjectURL(blob),
      mimeType,
      fileName,
      file,
    })
  }

  return fitImageForPostCard({
    uri: dataUrl,
    mimeType,
    fileName,
  })
}
