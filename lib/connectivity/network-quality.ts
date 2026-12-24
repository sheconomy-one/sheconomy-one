export type NetworkQuality = 'offline' | 'slow' | 'moderate' | 'fast'

export type NetworkQualityState = {
  type?: string | null
  details?: {
    cellularGeneration?: string | null
    isConnectionExpensive?: boolean | null
  } | null
}

let current: NetworkQuality = 'fast'

/** Last classified connection quality. Defaults to fast until NetInfo reports. */
export function getNetworkQuality(): NetworkQuality {
  return current
}

export function setNetworkQuality(next: NetworkQuality): void {
  current = next
}

/**
 * Map a NetInfo snapshot onto a coarse quality bucket.
 * Wi-Fi stays fast. 4G/5G is moderate so first paint keeps the radio.
 * 3G/2G and unknown cellular skip background downloads.
 */
export function qualityFromNetInfo(state: NetworkQualityState, online: boolean): NetworkQuality {
  if (!online) return 'offline'

  const type = (state.type ?? '').toLowerCase()
  if (type === 'wifi' || type === 'ethernet' || type === 'vpn') return 'fast'

  const generation = (state.details?.cellularGeneration ?? '').toLowerCase()
  if (generation === '2g' || generation === '3g') return 'slow'
  if (generation === '4g' || generation === '5g') return 'moderate'
  if (type === 'cellular') return 'slow'
  if (state.details?.isConnectionExpensive) return 'moderate'
  return 'fast'
}

/** True when background image/feed prefetch should stay off the radio. */
export function shouldSkipBackgroundPrefetch(quality: NetworkQuality = current): boolean {
  return quality === 'offline' || quality === 'slow'
}
