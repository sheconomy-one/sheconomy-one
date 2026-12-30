import { type CSSProperties } from 'react'
import { Platform } from 'react-native'

import { ShopSpotlightCard } from '~/commerce/components/ShopSpotlightCard'
import type { ShopSummary } from '~/commerce/lib/commerce'
import { getShopSlug } from '~/commerce/lib/seo-urls'
import { XStack, YStack } from '~/components/ui/chrome'
import { useDeferredReveal } from '~/hooks/useDeferredReveal'
import { useStableWindowDimensions } from '~/hooks/useStableWindowDimensions'
import { commerceRoutes } from '~/lib/routes'
import { toTitleCase } from '~/lib/text-case'
type ShopGridProps = {
  shops: ShopSummary[]
  columns?: 1 | 2 | 3 | 4 | 5 | 6
}

const GRID_GAP = 16

/** Full-width responsive shop grid — cards stretch to fill each row. */
export function ShopGrid({ shops, columns: requestedColumns = 4 }: ShopGridProps) {
  const { width: windowWidth } = useStableWindowDimensions()
  const { revealed, placeholderRef } = useDeferredReveal(true)
  // Shop cards need ~240px; phones get a single column.
  const columns = Math.max(1, Math.min(requestedColumns, Math.floor(windowWidth / 260)))
  if (Platform.OS === 'web') {
    const gridStyle: CSSProperties = {
      display: 'grid',
      gap: GRID_GAP,
      width: '100%',
      alignContent: 'start',
      alignItems: 'stretch',
    }
    // First paint covers a phone viewport plus the next row. Remaining cards
    // mount shortly after so the shops tab fills in under 3s without a scroll.
    const firstPaintCount = 8
    const firstPaint = shops.slice(0, firstPaintCount)
    const rest = shops.slice(firstPaintCount)
    const restMinHeight = Math.ceil(rest.length / 2) * 216
    const renderShop = (shop: ShopSummary, index: number) => (
      <div key={shop.id} style={{ width: '100%', minWidth: 0, alignSelf: 'stretch' }}>
        <ShopSpotlightCard shop={shop} fill priority={index < 4} />
      </div>
    )
    return (
      <>
        <div data-shop-grid="true" style={gridStyle}>
          {firstPaint.map((shop, index) => renderShop(shop, index))}
          {rest.length > 0 ? (
            revealed ? (
              rest.map((shop, index) => renderShop(shop, index + firstPaintCount))
            ) : (
              <div
                ref={placeholderRef}
                data-grid-placeholder="true"
                style={{ gridColumn: '1 / -1', width: '100%', minHeight: restMinHeight }}
              />
            )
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

  // Floored so a full row never rounds past 100% and wraps its last card.
  const slotWidth = `${Math.floor((100 / columns) * 1000) / 1000}%` as const

  const rows: ShopSummary[][] = []
  for (let i = 0; i < shops.length; i += columns) {
    rows.push(shops.slice(i, i + columns))
  }

  return (
    <YStack width="100%" gap={GRID_GAP}>
      {rows.map((row, rowIndex) => (
        <XStack key={row[0]?.id ?? `shop-row-${rowIndex}`} width="100%" alignItems="stretch">
          {row.map((shop, slot) => (
            <XStack
              key={shop.id}
              width={slotWidth}
              minWidth={0}
              paddingLeft={(slot * GRID_GAP) / columns}
              paddingRight={((columns - 1 - slot) * GRID_GAP) / columns}
              alignSelf="stretch"
            >
              <ShopSpotlightCard shop={shop} fill priority={rowIndex * columns + slot < 6} />
            </XStack>
          ))}
          {row.length < columns
            ? Array.from({ length: columns - row.length }, (_, padIndex) => (
                <XStack key={`shop-pad-${rowIndex}-${padIndex}`} width={slotWidth} minWidth={0} />
              ))
            : null}
        </XStack>
      ))}
    </YStack>
  )
}
