/** Resize and re-encode a device or remote image as a JPEG data URL on iOS/Android. */
export async function nativeImageDataUrl(
  uri: string,
  maxEdge: number,
  quality: number,
): Promise<string | null> {
  try {
    const [ImageManipulator, { getImageSize }] = await Promise.all([
      import('expo-image-manipulator'),
      import('~/lib/media/crop-image'),
    ])
    const size = await getImageSize(uri).catch(() => null)
    const actions: { resize: { width?: number; height?: number } }[] = []
    if (size && Math.max(size.width, size.height) > maxEdge) {
      actions.push({
        resize: size.width >= size.height ? { width: maxEdge } : { height: maxEdge },
      })
    }
    const result = await ImageManipulator.manipulateAsync(uri, actions, {
      compress: quality,
      format: ImageManipulator.SaveFormat.JPEG,
      base64: true,
    })
    return result.base64 ? `data:image/jpeg;base64,${result.base64}` : null
  } catch {
    return null
  }
}
