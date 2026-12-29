/**
 * Display-only casing for seller- and member-entered names. Never write the
 * result back to the database — sellers keep exactly what they typed.
 */

const MINOR_WORDS = new Set([
  'a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'from', 'in', 'into', 'nor',
  'of', 'on', 'or', 'per', 'the', 'to', 'vs', 'via', 'with',
])

/** Stay uppercase even when the whole string arrived in caps. */
const ACRONYMS = new Set([
  'AC', 'AI', 'B2B', 'CBSE', 'DIY', 'DVD', 'EV', 'FAQ', 'GST', 'HD', 'HDPE', 'ICSE', 'ID',
  'IT', 'LED', 'LLP', 'MRP', 'NGO', 'NGOS', 'OTG', 'PC', 'PVC', 'SHG', 'SHGS', 'SUV', 'TV',
  'UAE', 'UK', 'UPVC', 'USA', 'USB',
  'XL', 'XS', 'XXL', 'XXXL', '2XL', '3XL', '4XL',
])

const LETTER = /\p{L}/u
const UPPER = /\p{Lu}/u
const LOWER = /\p{Ll}/u
const BREAK_BEFORE = /[|:–—\-/(]$/

const BRAND_WORDS: Record<string, string> = {
  sheconomy: 'SHEconomy',
  shepay: 'SHEPay',
}

function isAllCaps(text: string): boolean {
  return UPPER.test(text) && !LOWER.test(text)
}

function capitalizeFirstLetter(word: string): string {
  const index = word.search(LETTER)
  if (index < 0) return word
  return word.slice(0, index) + word.charAt(index).toLocaleUpperCase() + word.slice(index + 1)
}

/** One hyphen-free piece of a word, e.g. "poly" in "poly-cotton". */
function casePart(part: string, shouting: boolean, minor: boolean): string {
  if (!LETTER.test(part)) return part
  // Sizes and units like 200g, 9x9, 3XL keep their casing.
  if (/\d/.test(part)) return part
  const bare = part.replace(/[^\p{L}\p{N}]/gu, '')
  const brand = BRAND_WORDS[bare.toLocaleLowerCase()]
  if (typeof brand === 'string') return part.replace(bare, brand)
  if (ACRONYMS.has(bare.toUpperCase()) && (shouting || isAllCaps(bare))) {
    return part.replace(bare, bare.toUpperCase())
  }
  if (!shouting) {
    // Short caps are usually acronyms (MDF, KG, MP); longer caps words are shouting.
    if (bare.length > 1 && bare.length <= 3 && isAllCaps(bare)) return part
    // Intentional mixed styling: iPhone, eBay, McCain.
    if (/^\p{Ll}\p{Lu}/u.test(bare)) return part
    if (UPPER.test(bare.slice(1)) && LOWER.test(bare)) return capitalizeFirstLetter(part)
  }
  const lower = part.toLocaleLowerCase()
  if (minor) return lower
  return capitalizeFirstLetter(lower)
}

/**
 * "jute and fabric braided purse with tassel" → "Jute and Fabric Braided Purse with Tassel".
 * ALL-CAPS input is softened; deliberate brand caps inside mixed text are kept.
 */
export function toTitleCase(value: string | null | undefined): string {
  if (!value) return ''
  const text = value.replace(/\s+/g, ' ').trim()
  if (!text) return ''
  const shouting = isAllCaps(text) && text.replace(/[^\p{L}]/gu, '').length > 3
  const words = text.split(' ')

  return words
    .map((word, index) => {
      const startsPhrase = index === 0 || BREAK_BEFORE.test(words[index - 1] ?? '')
      const endsPhrase = index === words.length - 1
      const bare = word.replace(/[^\p{L}]/gu, '').toLocaleLowerCase()
      // "9 x 9 inch" — a lone x between numbers is a dimension, not a word.
      if (bare === 'x' && /\d/.test(words[index - 1] ?? '') && /\d/.test(words[index + 1] ?? '')) {
        return word.toLocaleLowerCase()
      }
      const minor = !startsPhrase && !endsPhrase && MINOR_WORDS.has(bare)
      return word
        .split('-')
        .map((part, partIndex) => casePart(part, shouting, minor && partIndex === 0))
        .join('-')
    })
    .join(' ')
}

/**
 * "HANDMADE WITH LOVE. SHIPS IN 2 DAYS" → "Handmade with love. Ships in 2 days".
 * Mixed-case text keeps its words; only the first letter of each sentence is raised.
 */
export function toSentenceCase(value: string | null | undefined): string {
  if (!value) return ''
  const text = value.replace(/[ \t]+/g, ' ').trim()
  if (!text) return ''
  const base = isAllCaps(text) && text.replace(/[^\p{L}]/gu, '').length > 3
    ? text.toLocaleLowerCase()
    : text
  return base.replace(/(^|[.!?]\s+|\n\s*)([^\p{L}\p{N}\s]*)(\p{L})/gu, (_match, lead: string, gap: string, letter: string) =>
    `${lead}${gap}${letter.toLocaleUpperCase()}`,
  )
}
