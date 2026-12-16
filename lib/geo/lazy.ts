import type { GeoOption } from '~/lib/geo/types'
import { getStateByName, resolveCountryCode } from '~/lib/geo/data'

type CityModule = typeof import('country-state-city/lib/city')

let cityModulePromise: Promise<CityModule> | null = null

function loadCityModule(): Promise<CityModule> {
  if (!cityModulePromise) {
    cityModulePromise = import('country-state-city/lib/city')
  }
  return cityModulePromise
}

export async function getCitiesOfState(countryCode: string, stateName: string) {
  const state = getStateByName(countryCode, stateName)
  if (!state) return []

  const { default: City } = await loadCityModule()
  return City.getCitiesOfState(resolveCountryCode(countryCode), state.isoCode).sort((a, b) =>
    a.name.localeCompare(b.name),
  )
}

export async function loadCityOptions(
  countryCode: string,
  stateIsoCode: string,
): Promise<GeoOption[]> {
  const { default: City } = await loadCityModule()
  return City.getCitiesOfState(countryCode, stateIsoCode)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((city) => ({
      value: city.name,
      label: city.name,
    }))
}
