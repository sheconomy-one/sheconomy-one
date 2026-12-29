import { Linking, Platform } from 'react-native'

import { normalizePayuIntentUri, type PayuPaymentModeId } from '~/commerce/lib/payu-payment-modes'

/**
 * Web desktop cannot open GPay/PhonePe intents — PayU mandates QR for web.
 * Native Android/iOS should open the UPI app (Smart Intent / deeplink).
 */
export function payuUpiShouldShowQr(modeId: PayuPaymentModeId): boolean {
  if (Platform.OS === 'web') return true
  return modeId === 'upi_qr'
}

/** Prefer app-specific schemes on native when PayU returned a generic upi:// link. */
export function payuUpiLaunchCandidates(
  intentUri: string,
  modeId: PayuPaymentModeId,
): string[] {
  const base = normalizePayuIntentUri(intentUri)
  if (!base) return []

  const query = base.includes('?') ? base.slice(base.indexOf('?') + 1) : ''
  const out: string[] = []

  if (modeId === 'upi_gpay') {
    if (query) {
      out.push(`tez://upi/pay?${query}`)
      out.push(`gpay://upi/pay?${query}`)
    }
  }
  if (modeId === 'upi_phonepe') {
    if (query) out.push(`phonepe://pay?${query}`)
  }
  if (modeId === 'upi_paytm') {
    if (query) out.push(`paytmmp://pay?${query}`)
  }

  out.push(base)
  return [...new Set(out)]
}

/** Open UPI app on native; no-op on web (caller shows QR). */
export async function launchPayuUpiIntent(
  intentUri: string,
  modeId: PayuPaymentModeId,
): Promise<boolean> {
  if (Platform.OS === 'web') return false
  const candidates = payuUpiLaunchCandidates(intentUri, modeId)
  for (const url of candidates.length ? candidates : [intentUri]) {
    try {
      // canOpenURL reports false for schemes missing from the app manifest,
      // so try each UPI app directly and move on when it is not installed.
      await Linking.openURL(url)
      return true
    } catch {
      // try next scheme
    }
  }
  return false
}

/**
 * Resolve an app link opened inside a payment WebView (UPI, wallet, or Android
 * `intent://`) into URLs the OS can launch. Returns null for normal web pages.
 */
export function paymentWebViewAppLinks(url: string): string[] | null {
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(url)?.[1]?.toLowerCase()
  if (!scheme) return null
  if (['http', 'https', 'about', 'data', 'blob', 'file', 'javascript'].includes(scheme)) return null
  if (scheme !== 'intent') return [url]

  const [target, extras = ''] = url.slice('intent:'.length).split('#Intent;')
  const params = new Map<string, string>()
  for (const part of extras.split(';')) {
    const eq = part.indexOf('=')
    if (eq > 0) params.set(part.slice(0, eq), part.slice(eq + 1))
  }
  const links: string[] = []
  const inner = params.get('scheme')
  if (inner) links.push(`${inner}:${target}`)
  const fallback = params.get('S.browser_fallback_url')
  if (fallback) {
    try {
      const decoded = decodeURIComponent(fallback)
      if (/^https?:\/\//i.test(decoded)) links.push(decoded)
    } catch {
      // Ignore a malformed fallback.
    }
  }
  return links
}

/** Hand a payment WebView app link to the OS. Returns false when the WebView should load it. */
export function openPaymentWebViewAppLink(url: string, onUnavailable?: () => void): boolean {
  const links = paymentWebViewAppLinks(url)
  if (!links) return false
  void (async () => {
    for (const link of links) {
      try {
        await Linking.openURL(link)
        return
      } catch {
        // Try the next candidate.
      }
    }
    onUnavailable?.()
  })()
  return true
}
