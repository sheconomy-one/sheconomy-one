/** Storefront metadata keys. Keep this file free of vendor publish / zod imports. */
export const LISTING_STOREFRONT_METADATA_KEYS = {
  SALE_PRICE: 'sale_price',
  SALE_START_AT: 'sale_start_at',
  SALE_END_AT: 'sale_end_at',
  FOLLOWERS_ONLY: 'followers_only',
  ALLOW_PREORDER: 'allow_preorder',
  EXPECTED_SHIP_AT: 'expected_ship_at',
  REPLENISHABLE: 'replenishable',
} as const

/** Card previews and slimmed payloads can carry null metadata. */
function readMetadataValue(meta: unknown, key: string): unknown {
  if (!meta || typeof meta !== 'object') return undefined
  return (meta as Record<string, unknown>)[key]
}

export function readMetadataBoolean(meta: unknown, key: string, fallback: boolean): boolean {
  const value = readMetadataValue(meta, key)
  if (typeof value === 'boolean') return value
  if (value === 'true') return true
  if (value === 'false') return false
  return fallback
}

/** Keys listing cards and fulfillment chips actually read on the storefront. */
export const STOREFRONT_LISTING_METADATA_KEYS = [
  LISTING_STOREFRONT_METADATA_KEYS.SALE_PRICE,
  LISTING_STOREFRONT_METADATA_KEYS.SALE_START_AT,
  LISTING_STOREFRONT_METADATA_KEYS.SALE_END_AT,
  LISTING_STOREFRONT_METADATA_KEYS.FOLLOWERS_ONLY,
  LISTING_STOREFRONT_METADATA_KEYS.ALLOW_PREORDER,
  LISTING_STOREFRONT_METADATA_KEYS.EXPECTED_SHIP_AT,
  LISTING_STOREFRONT_METADATA_KEYS.REPLENISHABLE,
  'processing_days_min',
  'processing_days_max',
  'transit_days_min',
  'transit_days_max',
  'ships_from',
  'returns_policy',
] as const

/**
 * Drop migration/API blobs from card payloads. Shop/browse SSR was shipping
 * ~15KB of unused listing_metadata per item and stalling first HTML.
 */
export function slimStorefrontListingMetadata(
  meta: unknown,
): Record<string, unknown> | null {
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return null
  const source = meta as Record<string, unknown>
  const next: Record<string, unknown> = {}
  for (const key of STOREFRONT_LISTING_METADATA_KEYS) {
    if (source[key] !== undefined) next[key] = source[key]
  }
  return Object.keys(next).length ? next : null
}

export function slimStorefrontListingSummary<T extends { listing_metadata?: unknown }>(
  listing: T,
): T {
  return {
    ...listing,
    listing_metadata: slimStorefrontListingMetadata(listing.listing_metadata),
  }
}

export function readMetadataString(meta: unknown, key: string, fallback = ''): string {
  const value = readMetadataValue(meta, key)
  if (value === null || value === undefined) return fallback
  return String(value)
}
