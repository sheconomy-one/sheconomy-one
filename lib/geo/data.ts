import Country from 'country-state-city/lib/country'
import State from 'country-state-city/lib/state'
import type { ICountry, IState } from 'country-state-city'

import type { GeoOption } from '~/lib/geo/types'

let countriesCache: ICountry[] | null = null

export function getAllGeoCountries(): ICountry[] {
  if (!countriesCache) {
    countriesCache = Country.getAllCountries().sort((a, b) => a.name.localeCompare(b.name))
  }
  return countriesCache
}

function toIsoString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

export function getCountryByCode(isoCode: string): ICountry | undefined {
  const code = toIsoString(isoCode)
  if (!code) return undefined
  return Country.getCountryByCode(code.toUpperCase())
}

export function getCountryName(isoCode: string, fallback?: string | null): string {
  const code = toIsoString(isoCode)
  const fallbackText = toIsoString(fallback)
  if (!code) return fallbackText || ''
  const byCode = getCountryByCode(code)
  if (byCode) return byCode.name
  const byName = getAllGeoCountries().find(
    (country) => country.name.toLowerCase() === code.toLowerCase(),
  )
  return byName?.name ?? fallbackText ?? code
}

export function resolveCountryCode(value: string | null | undefined): string {
  const raw = toIsoString(value)
  if (!raw) return getDefaultCountryCode()
  if (getCountryByCode(raw)) return raw.toUpperCase()
  const byName = getAllGeoCountries().find(
    (country) => country.name.toLowerCase() === raw.toLowerCase(),
  )
  return byName?.isoCode ?? raw.toUpperCase()
}

/** India is the pre-selected country across SHEconomy (home market). */
export function getDefaultCountryCode(): string {
  return 'IN'
}

export function getStatesOfCountry(countryCode: string): IState[] {
  const code = resolveCountryCode(countryCode)
  return State.getStatesOfCountry(code).sort((a, b) => a.name.localeCompare(b.name))
}

export function getStateByName(countryCode: string, stateName: string): IState | undefined {
  const normalized = toIsoString(stateName).toLowerCase()
  if (!normalized) return undefined
  return getStatesOfCountry(countryCode).find((state) => state.name.toLowerCase() === normalized)
}

export function countryToOption(country: ICountry): GeoOption {
  return {
    value: country.isoCode,
    label: country.name,
    meta: country.isoCode,
  }
}

export function stateToOption(state: IState): GeoOption {
  return {
    value: state.name,
    label: state.name,
    meta: state.isoCode,
  }
}

export function cityToOption(city: ICity): GeoOption {
  return {
    value: city.name,
    label: city.name,
  }
}

export { filterGeoOptions } from '~/lib/geo/filter-options'

export function countryFlagEmoji(isoCode: string): string {
  const country = getCountryByCode(isoCode)
  if (country?.flag) return country.flag
  const code = toIsoString(isoCode).toUpperCase()
  if (code.length !== 2) return '🏳️'
  return String.fromCodePoint(...[...code].map((char) => 0x1f1e6 - 65 + char.charCodeAt(0)))
}
