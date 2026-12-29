import { APP_LAYOUT } from '~/lib/layout/constants'

/**
 * Phone class players stay 16:9. iPad / large tablets would otherwise paint a
 * full-width 16:9 frame that fills the landscape viewport and hide the title,
 * stats, and enroll actions below the fold.
 */
export function classProgramPlayerMaxHeight(
  windowWidth: number,
  windowHeight: number,
): number | null {
  if (windowWidth < APP_LAYOUT.tabletSideRailMinWidth) return null
  const sixteenNine = Math.round((windowWidth * 9) / 16)
  const capped = Math.round(Math.min(windowHeight * 0.46, 480, sixteenNine))
  return Math.max(240, capped)
}

/** Width that keeps a capped player at 16:9 instead of cropping the frame. */
export function classProgramPlayerMaxWidth(maxHeight: number): number {
  return Math.round((maxHeight * 16) / 9)
}

/** Large native tablets get the side-by-side watch layout. */
export const CLASS_TABLET_TWO_COLUMN_MIN_WIDTH = 1100

export function usesClassTwoColumnLayout(
  isDesktop: boolean,
  isNative: boolean,
  windowWidth: number,
): boolean {
  return isDesktop || (isNative && windowWidth >= CLASS_TABLET_TWO_COLUMN_MIN_WIDTH)
}

/** Native up-next rail takes the width left over beside the capped player. */
export function classTabletRailWidth(windowWidth: number, windowHeight: number): number {
  const maxHeight = classProgramPlayerMaxHeight(windowWidth, windowHeight)
  if (maxHeight == null) return 360
  const leftover = windowWidth - 64 - classProgramPlayerMaxWidth(maxHeight)
  return Math.round(Math.min(480, Math.max(320, leftover)))
}
