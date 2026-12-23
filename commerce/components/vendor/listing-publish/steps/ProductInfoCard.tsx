import { useMemo } from 'react'

import { parseKeyFeatures } from '~/commerce/lib/listing-product-info'
import { GeoSelectField } from '~/components/geo'
import { Field, Input, Text, TextArea, YStack } from '~/components/ui'
import { getCountryName, resolveCountryCode } from '~/lib/geo'
import { countryToOption, getAllGeoCountries } from '~/lib/geo/data'
import { LISTING_VALIDATION } from '~/lib/listing/listing.type'
import type { AppUiTokens } from '~/lib/theme/app-ui'

import { ListingPublishCard, ListingPublishFieldError } from '../ListingPublishCard'

type ProductInfoCardProps = {
  ui: AppUiTokens
  productInfo: Record<string, unknown> | undefined
  errors: Record<string, string>
  onChange: (next: Record<string, unknown>) => void
}

const MIN_FEATURES = LISTING_VALIDATION.KEY_FEATURES.MIN_COUNT
const MAX_FEATURES = LISTING_VALIDATION.KEY_FEATURES.MAX_COUNT

function text(info: Record<string, unknown>, key: string): string {
  const value = info[key]
  return typeof value === 'string' ? value : ''
}

/** Brand, maker, origin, and key features. Publish requires these for physical products. */
export function ProductInfoCard({ ui, productInfo, errors, onChange }: ProductInfoCardProps) {
  const info = productInfo ?? {}
  const countryOptions = useMemo(() => getAllGeoCountries().map(countryToOption), [])
  const countryName = text(info, 'country_of_origin')
  const countryCode = countryName ? resolveCountryCode(countryName) : ''

  // Keep blank rows while typing; parseKeyFeatures drops them for validation and display.
  const savedFeatures = Array.isArray(info.key_features)
    ? info.key_features.map((item) => (typeof item === 'string' ? item : ''))
    : parseKeyFeatures(info.key_features)
  const filledCount = savedFeatures.filter((item) => item.trim()).length
  const featureRows = Array.from(
    { length: Math.min(MAX_FEATURES, Math.max(MIN_FEATURES, savedFeatures.length, filledCount + 1)) },
    (_, index) => savedFeatures[index] ?? '',
  )

  function set(key: string, value: string) {
    onChange({ ...info, [key]: value })
  }

  function setFeature(index: number, value: string) {
    const next = [...featureRows]
    next[index] = value
    onChange({ ...info, key_features: next })
  }

  return (
    <ListingPublishCard ui={ui} title="Product Information">
      <Text fontSize={12} color={ui.textSecondary} lineHeight={18}>
        Shown to buyers under Product details. Required for physical products.
      </Text>

      <Field label="Brand" required error={errors.brand}>
        <Input
          value={text(info, 'brand')}
          onChangeText={(value) => set('brand', value)}
          placeholder="Your brand or shop name"
          invalid={!!errors.brand}
        />
      </Field>

      <Field label="Product type" required error={errors.generic_name}>
        <Input
          value={text(info, 'generic_name')}
          onChangeText={(value) => set('generic_name', value)}
          placeholder="e.g. Scented candle, Tote bag, Earrings"
          invalid={!!errors.generic_name}
        />
      </Field>

      <Field label="Made by" required error={errors.manufacturer_name}>
        <Input
          value={text(info, 'manufacturer_name')}
          onChangeText={(value) => set('manufacturer_name', value)}
          placeholder="Maker or manufacturer name"
          invalid={!!errors.manufacturer_name}
        />
      </Field>

      <Field label="Maker address" required error={errors.manufacturer_address}>
        <TextArea
          value={text(info, 'manufacturer_address')}
          onChangeText={(value) => set('manufacturer_address', value)}
          placeholder="Where the product is made"
          minHeight={64}
        />
      </Field>

      <GeoSelectField
        label="Country of origin"
        value={countryCode}
        displayValue={countryName || (countryCode ? getCountryName(countryCode) : '')}
        placeholder="Select country"
        options={countryOptions}
        onChange={(code) => set('country_of_origin', getCountryName(code) || code)}
        sheetTitle="Select country of origin"
        searchPlaceholder="Search countries"
        showFlags
        required
      />
      <ListingPublishFieldError ui={ui} message={errors.country_of_origin} />

      <Field label="Net quantity">
        <Input
          value={text(info, 'net_quantity')}
          onChangeText={(value) => set('net_quantity', value)}
          placeholder="e.g. 1 piece, 200 g"
        />
      </Field>

      <YStack gap="$2">
        <Text fontSize={13} fontWeight="700" color={ui.text}>
          Key features (at least {MIN_FEATURES})
        </Text>
        {featureRows.map((feature, index) => (
          <Input
            key={`feature-${index}`}
            value={feature}
            onChangeText={(value) => setFeature(index, value)}
            placeholder={`Feature ${index + 1}, e.g. Hand-poured with natural soy wax`}
            invalid={!!errors.key_features && feature.trim().length < LISTING_VALIDATION.KEY_FEATURES.MIN_LENGTH}
          />
        ))}
        <ListingPublishFieldError ui={ui} message={errors.key_features} />
      </YStack>
    </ListingPublishCard>
  )
}
