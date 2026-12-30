import { test, expect } from '@playwright/test'

import { assertNoCrashes, gotoAndHydrate, gotoHydrated } from './helpers'

/**
 * Mobile (iPhone 13 project) guest interactions.
 */
test.describe('guest mobile commerce tabs', () => {
  test('Shops is not a bottom tab and /shops still loads', async ({ page }) => {
    const pageErrors = await gotoHydrated(page, '/')
    expect(pageErrors).toEqual([])

    await expect(page.getByRole('tab', { name: 'Shops' })).toHaveCount(0)
    const { guards } = await gotoAndHydrate(page, '/shops')
    assertNoCrashes('/shops', guards)
    await expect(page).toHaveURL(/\/shops/)
  })

  test('Create shop bottom tab is present with full label', async ({ page }) => {
    const pageErrors = await gotoHydrated(page, '/')
    expect(pageErrors).toEqual([])
    await expect(page.getByRole('tab', { name: /create shop|manage shop/i })).toBeVisible({
      timeout: 20_000,
    })
  })

  test('guest community route shows sign-in on mobile', async ({ page }) => {
    const pageErrors = await gotoHydrated(page, '/community')
    expect(pageErrors).toEqual([])
    await expect(page.locator('body')).toContainText(/sign in|otp|email|phone|continue|welcome to sheconomy/i, {
      timeout: 20_000,
    })
  })
})
