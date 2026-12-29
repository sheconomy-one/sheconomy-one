import { describe, expect, it } from 'vitest'

import { paymentWebViewAppLinks } from '~/commerce/lib/payu-upi-launch'

describe('paymentWebViewAppLinks', () => {
  it('leaves web pages inside the WebView', () => {
    expect(paymentWebViewAppLinks('https://secure.payu.in/_payment')).toBeNull()
    expect(paymentWebViewAppLinks('about:blank')).toBeNull()
    expect(paymentWebViewAppLinks('')).toBeNull()
  })

  it('hands UPI links to the OS', () => {
    expect(paymentWebViewAppLinks('upi://pay?pa=a@b')).toEqual(['upi://pay?pa=a@b'])
  })

  it('rewrites Android intent links', () => {
    expect(
      paymentWebViewAppLinks(
        'intent://pay?pa=a@b#Intent;scheme=upi;package=com.example;S.browser_fallback_url=https%3A%2F%2Fexample.com;end',
      ),
    ).toEqual(['upi://pay?pa=a@b', 'https://example.com'])
  })
})
