/**
 * NetInfo's default web probe treats only HTTP 200 as reachable.
 * Local One/Vite can answer `/` with 404 while the app is healthy, which
 * makes the probe retry every 5s. Any HTTP response means the network is up.
 */
export function isReachabilityResponseOk(response: { status: number }): boolean {
  return response.status > 0 && response.status < 500
}
