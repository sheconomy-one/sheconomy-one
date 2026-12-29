import { APP_LAYOUT } from '~/lib/layout/constants'

/**
 * Phone PDPs keep a square swipe gallery. iPad / large tablets would otherwise
 * paint a full-width square that fills the landscape viewport and hide the
 * title, price, and buy actions below the fold.
 */
export function listingMobileGalleryHeight(
  windowWidth: number,
  windowHeight: number,
): number | null {
  if (windowWidth < APP_LAYOUT.tabletSideRailMinWidth) return null
  const capped = Math.round(Math.min(windowHeight * 0.48, 520, windowWidth))
  return Math.max(280, capped)
}

/** Native tablets at least this wide use the two-column product page. */
export const LISTING_TABLET_TWO_COLUMN_MIN_WIDTH = 1000

export function usesListingTwoColumnLayout(isDesktop: boolean, isNative: boolean, windowWidth: number) {
  return isDesktop || (isNative && windowWidth >= LISTING_TABLET_TWO_COLUMN_MIN_WIDTH)
}

/** Native tablets keep purchase actions pinned above the in-flow tab bar. */
export function usesListingStickyBuyBar(isDesktop: boolean, isNative: boolean, windowWidth: number) {
  return !isDesktop && (isNative || !usesListingTwoColumnLayout(isDesktop, isNative, windowWidth))
}
