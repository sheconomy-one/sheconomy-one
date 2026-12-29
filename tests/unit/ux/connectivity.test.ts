import { describe, expect, it } from 'vitest'

import { isReachabilityResponseOk } from '~/lib/connectivity/reachability'
import { resolveOnline } from '~/lib/connectivity/resolve-online'

describe('resolveOnline', () => {
  it('is offline when disconnected', () => {
    expect(resolveOnline({ isConnected: false, isInternetReachable: true })).toBe(false)
    expect(resolveOnline({ isConnected: false, isInternetReachable: false })).toBe(false)
    expect(resolveOnline({ isConnected: false, isInternetReachable: null })).toBe(false)
  })

  it('is online when the link is up even if reachability is false', () => {
    // Web NetInfo often reports unreachable while localhost / LAN still works.
    expect(resolveOnline({ isConnected: true, isInternetReachable: false })).toBe(true)
  })

  it('is online when connected and reachable/unknown', () => {
    expect(resolveOnline({ isConnected: true, isInternetReachable: true })).toBe(true)
    expect(resolveOnline({ isConnected: true, isInternetReachable: null })).toBe(true)
  })

  it('uses reachability only when link state is unknown', () => {
    expect(resolveOnline({ isConnected: null, isInternetReachable: false })).toBe(false)
    expect(resolveOnline({ isConnected: undefined, isInternetReachable: false })).toBe(false)
    expect(resolveOnline({ isConnected: null, isInternetReachable: true })).toBe(true)
    expect(resolveOnline({ isConnected: null, isInternetReachable: null })).toBe(true)
  })
})

describe('isReachabilityResponseOk', () => {
  it('treats any HTTP response below 500 as a live network', () => {
    expect(isReachabilityResponseOk({ status: 200 })).toBe(true)
    expect(isReachabilityResponseOk({ status: 404 })).toBe(true)
    expect(isReachabilityResponseOk({ status: 301 })).toBe(true)
  })

  it('treats server errors and empty statuses as unreachable', () => {
    expect(isReachabilityResponseOk({ status: 500 })).toBe(false)
    expect(isReachabilityResponseOk({ status: 0 })).toBe(false)
  })
})
