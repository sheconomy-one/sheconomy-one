import { useAppLayout } from '~/hooks/useAppLayout'
import { useStableWindowDimensions } from '~/hooks/useStableWindowDimensions'
import { APP_LAYOUT } from '~/lib/layout/constants'

import {
  sellerLandingBenefitCardWidth,
  sellerLandingBenefitColumns,
  sellerLandingIsWideLayout,
} from '~/components/seller-landing/seller-landing-layout'

export {
  sellerLandingBenefitCardWidth,
  sellerLandingBenefitColumns,
  sellerLandingIsWideLayout,
}

/**
 * Seller landing layout.
 * Middle and small screens — including every native phone/tablet — use the
 * compact native-app layout. Wide desktop marketing layout starts at 1021px web.
 */
export function useSellerLandingLayout() {
  const layout = useAppLayout()
  const { width } = useStableWindowDimensions()
  const isWideLayout = sellerLandingIsWideLayout(
    layout.isNative,
    width,
    APP_LAYOUT.desktopMinWidth,
  )
  const columns = sellerLandingBenefitColumns(width, isWideLayout)
  const gutter = isWideLayout ? 32 : layout.isTablet ? 20 : 16

  return {
    ...layout,
    width,
    isWideLayout,
    isCompact: !isWideLayout,
    columns,
    gutter,
    sectionPadY: isWideLayout ? 80 : 40,
    titleSize: isWideLayout ? 36 : 26,
    bodySize: isWideLayout ? 17 : 15,
  }
}
