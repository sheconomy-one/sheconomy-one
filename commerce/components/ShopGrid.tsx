import { type CSSProperties } from 'react'
import { Platform } from 'react-native'

import { ShopSpotlightCard } from '~/commerce/components/ShopSpotlightCard'
import type { ShopSummary } from '~/commerce/lib/commerce'
import { getShopSlug } from '~/commerce/lib/seo-urls'
import { ViewportMount } from '~/components/ViewportMount'
import { XStack } from '~/components/ui/chrome'
import { commerceRoutes } from '~/lib/routes'
import { toTitleCase } from '~/lib/text-case'
type ShopGridProps = {
  shops: ShopSummary[]
  columns?: 1 | 2 | 3 | 4 | 5 | 6
}

const GRID_GAP = 16

/** Full-width responsive shop grid — cards stretch to fill each row. */
export function ShopGrid({ shops, columns = 4 }: ShopGridProps) {
  const minWidth =
    columns === 6 ? 140 : columns === 5 ? 168 : columns === 4 ? 200 : columns === 3 ? 220 : columns === 2 ? 240 : 280

  const basis =
    columns === 6
      ? '15.5%'
      : columns === 5
        ? '18.5%'
        : columns === 4
          ? '23%'
          : columns === 3
            ? '31%'
            : columns === 2
              ? '47%'
              : '100%'

  if (Platform.OS === 'web') {
    const gridStyle: CSSProperties = {
      display: 'grid',
      gap: GRID_GAP,
      width: '100%',
      alignContent: 'start',
      alignItems: 'stretch',
    }
    // Phone viewport shows about two cards. Keep the rest off first paint/hydration.
    const firstPaintCount = 4
    const firstPaint = shops.slice(0, firstPaintCount)
    const rest = shops.slice(firstPaintCount)
    const renderShop = (shop: ShopSummary, index: number) => (
      <div key={shop.id} style={{ width: '100%', minWidth: 0, alignSelf: 'stretch' }}>
        <ShopSpotlightCard shop={shop} fill priority={index < 2} />
      </div>
    )
    return (
      <>
        <div data-shop-grid="true" style={gridStyle}>
          {firstPaint.map((shop, index) => renderShop(shop, index))}
          {rest.length > 0 ? (
            <div style={{ gridColumn: '1 / -1', width: '100%' }}>
              <ViewportMount rootMargin="0px" minHeight={Math.ceil(rest.length / 2) * 216} fallback={null}>
                <div data-shop-grid="true" style={gridStyle}>
                  {rest.map((shop, index) => renderShop(shop, index + firstPaintCount))}
                </div>
              </ViewportMount>
            </div>
          ) : null}
        </div>
        {rest.length > 0 ? (
          <nav
            aria-hidden="true"
            aria-label="More shops"
            style={{
              position: 'absolute',
              width: 1,
              height: 1,
              overflow: 'hidden',
              clip: 'rect(0 0 0 0)',
            }}
          >
            {rest.map((shop) => (
              <a
                key={shop.id}
                href={String(commerceRoutes.shop(getShopSlug(shop)))}
                tabIndex={-1}
              >
                {toTitleCase(shop.shop_name)}
              </a>
            ))}
          </nav>
        ) : null}
      </>
    )
  }

  return (
    <XStack gap="$4" flexWrap="wrap" width="100%" alignItems="stretch" alignContent="flex-start">
      {shops.map((shop, index) => (
        <XStack
          key={shop.id}
          flexBasis={basis}
          flexGrow={1}
          flexShrink={0}
          minWidth={minWidth}
          maxWidth={columns === 1 ? '100%' : undefined}
          alignSelf="stretch"
        >
          <ShopSpotlightCard shop={shop} fill priority={index < 2} />
        </XStack>
      ))}
    </XStack>
  )
}
