import { Platform } from 'react-native'

const bytesByBlob = new WeakMap<object, ArrayBuffer>()

/**
 * React Native cannot build a Blob from an ArrayBuffer. Wrap the bytes in a
 * Blob-shaped handle so callers that expect a Blob keep working, and let the
 * uploader read the original bytes back.
 */
export function uploadBlobFromBytes(buffer: ArrayBuffer, type: string): Blob {
  if (Platform.OS === 'web') return new Blob([buffer], { type })

  const blob = new Blob([], { type })
  bytesByBlob.set(blob, buffer)
  Object.defineProperties(blob, {
    size: { value: buffer.byteLength, configurable: true },
    type: { value: type, configurable: true },
    arrayBuffer: { value: async () => buffer, configurable: true },
    bytes: { value: async () => new Uint8Array(buffer), configurable: true },
  })
  return blob
}

export function bytesFromUploadBlob(body: unknown): ArrayBuffer | null {
  if (!body || typeof body !== 'object') return null
  return bytesByBlob.get(body) ?? null
}

function readBlobWithFileReader(blob: Blob): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    if (typeof FileReader === 'undefined') {
      reject(new Error('Could not read media bytes for upload.'))
      return
    }
    const reader = new FileReader()
    const timer = setTimeout(() => reject(new Error('Could not read media bytes for upload.')), 30_000)
    reader.onload = () => {
      clearTimeout(timer)
      const result = reader.result
      if (result && typeof result !== 'string') resolve(result as ArrayBuffer)
      else reject(new Error('Could not read media bytes for upload.'))
    }
    reader.onerror = () => {
      clearTimeout(timer)
      reject(new Error('Could not read media bytes for upload.'))
    }
    reader.readAsArrayBuffer(blob)
  })
}

/** Normalize any upload body to bytes that native networking can send. */
export async function toUploadBytes(body: Blob | ArrayBuffer | Uint8Array): Promise<Uint8Array> {
  if (body instanceof Uint8Array) return body
  if (body instanceof ArrayBuffer) return new Uint8Array(body)
  const known = bytesFromUploadBlob(body)
  if (known) return new Uint8Array(known)
  const buffer =
    Platform.OS === 'web' && typeof body.arrayBuffer === 'function'
      ? await body.arrayBuffer()
      : await readBlobWithFileReader(body)
  return new Uint8Array(buffer)
}

/** Read a picked document or remote file into an uploadable Blob on every platform. */
export async function uploadBlobFromUri(uri: string, fallbackType: string): Promise<Blob> {
  if (Platform.OS === 'web') {
    const response = await fetch(uri)
    return response.blob()
  }
  if (/^(file|content):/i.test(uri)) {
    try {
      const FileSystem = await import('expo-file-system/legacy')
      const base64 = await FileSystem.readAsStringAsync(uri, {
        encoding: FileSystem.EncodingType.Base64,
      })
      const binary = atob(base64)
      const bytes = new Uint8Array(binary.length)
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
      if (bytes.byteLength > 0) return uploadBlobFromBytes(bytes.buffer, fallbackType)
    } catch {
      // Fall back to fetch for unusual URI schemes.
    }
  }
  const response = await fetch(uri)
  if (response.ok === false && /^https?:/i.test(uri)) throw new Error('Could not read that file.')
  const type = response.headers.get('content-type')?.split(';')[0]?.trim()
  return uploadBlobFromBytes(await response.arrayBuffer(), type || fallbackType)
}
