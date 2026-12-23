import { languageLocale } from '~/lib/locale/region-data'

/** Normalize region language codes for SpeechRecognition / BCP-47 tags. */
export function speechRecognitionLocale(languageCode: string, countryCode?: string): string {
  const fromTable = languageLocale(languageCode)
  if (fromTable) return fromTable
  const country = (countryCode || 'US').toUpperCase()
  return `${languageCode}-${country}`
}
