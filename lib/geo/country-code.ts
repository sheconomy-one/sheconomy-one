function toIsoString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

const COUNTRY_ALIASES: Record<string, string> = {
  UK: 'GB',
  USA: 'US',
  UAE: 'AE',
}

let regionCache: Array<{ code: string; name: string }> | null = null
let nameToIso: Map<string, string> | null = null

function regionDisplay(): Intl.DisplayNames | null {
  try {
    if (typeof Intl !== 'undefined' && 'DisplayNames' in Intl) {
      return new Intl.DisplayNames(['en'], { type: 'region' })
    }
  } catch {
    // ignore
  }
  return null
}

/** India is the pre-selected country across SHEconomy (home market). */
export function getDefaultCountryCode(): string {
  return 'IN'
}

/** ISO-3166 region list from Intl — no country-state-city payload. */
export function listRegionCountries(): Array<{ code: string; name: string }> {
  if (regionCache) return regionCache
  const display = regionDisplay()
  const rows: Array<{ code: string; name: string }> = []
  for (let i = 65; i <= 90; i += 1) {
    for (let j = 65; j <= 90; j += 1) {
      const iso = String.fromCharCode(i, j)
      let name = iso
      try {
        name = display?.of(iso) || iso
      } catch {
        name = iso
      }
      if (!name || name === iso) continue
      rows.push({ code: iso, name })
    }
  }
  rows.sort((a, b) => a.name.localeCompare(b.name))
  regionCache = rows
  return rows
}

function countryNameIndex(): Map<string, string> {
  if (nameToIso) return nameToIso
  const map = new Map<string, string>()
  for (const row of listRegionCountries()) {
    map.set(row.name.toLowerCase(), row.code)
  }
  for (const [alias, iso] of Object.entries(COUNTRY_ALIASES)) {
    map.set(alias.toLowerCase(), iso)
  }
  nameToIso = map
  return map
}

/**
 * Resolve a country ISO code without loading country-state-city.
 * Two-letter codes stay ISO; names and common aliases map through Intl.
 */
export function resolveCountryCode(value: string | null | undefined): string {
  const raw = toIsoString(value)
  if (!raw) return getDefaultCountryCode()
  const upper = raw.toUpperCase()
  if (COUNTRY_ALIASES[upper]) return COUNTRY_ALIASES[upper]
  if (/^[A-Za-z]{2}$/.test(raw)) return upper
  return countryNameIndex().get(raw.toLowerCase()) ?? upper
}

export function getCountryName(isoCode: string, fallback?: string | null): string {
  const code = toIsoString(isoCode)
  const fallbackText = toIsoString(fallback)
  if (!code) return fallbackText || ''
  const iso = resolveCountryCode(code)
  if (/^[A-Z]{2}$/.test(iso)) {
    try {
      const name = regionDisplay()?.of(iso)
      if (name && name !== iso) return name
    } catch {
      // fall through
    }
    return fallbackText || iso
  }
  return fallbackText || code
}

export function countryFlagEmoji(isoCode: string): string {
  const code = resolveCountryCode(isoCode)
  if (code.length !== 2) return '🏳️'
  return String.fromCodePoint(...[...code].map((char) => 0x1f1e6 - 65 + char.charCodeAt(0)))
}
