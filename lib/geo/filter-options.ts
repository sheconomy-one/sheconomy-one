import type { GeoOption } from '~/lib/geo/types'

/** Filter already-loaded geo options without pulling country-state-city. */
export function filterGeoOptions(options: GeoOption[], query: string, limit = 80): GeoOption[] {
  const normalized = query.trim().toLowerCase()
  if (!normalized) return options.slice(0, limit)
  return options
    .filter(
      (option) =>
        option.label.toLowerCase().includes(normalized) ||
        option.value.toLowerCase().includes(normalized) ||
        option.meta?.toLowerCase().includes(normalized),
    )
    .slice(0, limit)
}
