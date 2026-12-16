import { describe, expect, it } from 'vitest'

import { getAllGeoCountries, getStatesOfCountry } from '~/lib/geo/data'
import { getCitiesOfState, loadCityOptions } from '~/lib/geo/lazy'

describe('geographic data', () => {
  it('loads country and state data without city data', () => {
    expect(getAllGeoCountries().some((country) => country.isoCode === 'IN')).toBe(true)
    expect(getStatesOfCountry('IN').some((state) => state.name === 'Maharashtra')).toBe(true)
  })

  it('loads city data on demand', async () => {
    const cities = await getCitiesOfState('IN', 'Maharashtra')
    expect(cities.some((city) => city.name === 'Mumbai')).toBe(true)

    const options = await loadCityOptions('IN', 'MH')
    expect(options).toContainEqual({ value: 'Mumbai', label: 'Mumbai' })
  })
})
