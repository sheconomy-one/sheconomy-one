import { describe, expect, it } from 'vitest'

import { formatSecurityAlertMessage } from '~/lib/notifications/security-alert-copy'

describe('security alert copy', () => {
  it('rewrites raw unknown-device timestamps into friendly sign-in copy', () => {
    const formatted = formatSecurityAlertMessage(
      'We detected a login from a new device: Unknown device  at 2026-12-21 06:03:13.439616+00',
      'security_alert',
    )
    expect(formatted).toMatch(/^We noticed a sign-in from a new device at /)
    expect(formatted).not.toMatch(/Unknown device/)
    expect(formatted).not.toMatch(/06:03:13\.439616/)
  })

  it('leaves unrelated notification messages unchanged', () => {
    expect(
      formatSecurityAlertMessage('9 item(s) · 10347.40 INR. Finish checkout in one place.', 'cart'),
    ).toBe('9 item(s) · 10347.40 INR. Finish checkout in one place.')
  })
})
