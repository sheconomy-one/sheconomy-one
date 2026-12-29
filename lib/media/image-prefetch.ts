import { Image as ExpoImage } from 'expo-image'
import { Platform } from 'react-native'

import {
  getNetworkQuality,
  shouldSkipBackgroundPrefetch,
} from '~/lib/connectivity/network-quality'

const WEB_CONCURRENCY = 4

const seen = new Set<string>()
const webQueue: string[] = []
let webActive = 0
let nativeQueue: string[] = []
let nativeScheduled = false

function onSlowConnection(): boolean {
  if (shouldSkipBackgroundPrefetch(getNetworkQuality())) return true
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return false
  const connection = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } })
    .connection
  if (!connection) return false
  return connection.saveData === true || /(^|-)(2g|3g)$/.test(connection.effectiveType ?? '')
}

function prefetchCap(): number {
  const quality = getNetworkQuality()
  if (quality === 'moderate') return 36
  return 96
}

function nativeBatchSize(): number {
  return getNetworkQuality() === 'moderate' ? 4 : 6
}

function whenIdle(task: () => void): void {
  const idle = (globalThis as { requestIdleCallback?: (cb: () => void, opts?: object) => number })
    .requestIdleCallback
  if (typeof idle === 'function') idle(task, { timeout: 2000 })
  else setTimeout(task, 200)
}

function pumpWeb(): void {
  while (webActive < WEB_CONCURRENCY && webQueue.length) {
    const url = webQueue.shift()!
    webActive += 1
    const img = new window.Image()
    img.decoding = 'async'
    ;(img as { fetchPriority?: string }).fetchPriority = 'low'
    const done = () => {
      webActive -= 1
      whenIdle(pumpWeb)
    }
    img.onload = done
    img.onerror = done
    img.src = url
  }
}

function flushNative(): void {
  nativeScheduled = false
  const batchSize = nativeBatchSize()
  const batch = nativeQueue.slice(0, batchSize)
  nativeQueue = nativeQueue.slice(batchSize)
  if (batch.length) {
    void ExpoImage.prefetch(batch, 'memory-disk')
      .catch(() => false)
      .finally(() => {
        if (nativeQueue.length && !nativeScheduled) {
          nativeScheduled = true
          setTimeout(flushNative, 50)
        }
      })
  }
}

/**
 * Warm the HTTP / disk cache for display-sized image URLs in the background.
 * Pass the exact URLs the screen will render so the later paint is a cache hit.
 */
export function prefetchImages(urls: ReadonlyArray<string | null | undefined>): void {
  if (typeof window === 'undefined' && Platform.OS === 'web') return
  if (onSlowConnection()) return
  const fresh: string[] = []
  for (const raw of urls) {
    const url = typeof raw === 'string' ? raw.trim() : ''
    if (
      !/^https?:\/\//.test(url) &&
      !url.startsWith('/_vercel/image') &&
      !url.startsWith('/api/image')
    ) {
      continue
    }
    if (seen.has(url) || seen.size >= prefetchCap()) continue
    seen.add(url)
    fresh.push(url)
  }
  if (!fresh.length) return

  if (Platform.OS === 'web') {
    webQueue.push(...fresh)
    whenIdle(pumpWeb)
    return
  }
  nativeQueue.push(...fresh)
  if (!nativeScheduled) {
    nativeScheduled = true
    setTimeout(flushNative, 0)
  }
}
