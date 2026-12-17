/** Strip unsafe tags/attributes while keeping basic formatting tags. */
export function sanitizeListingHtml(html: string): string {
  if (!html?.trim()) return ''

  return html
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, '')
    .replace(/\son\w+="[^"]*"/gi, '')
    .replace(/\son\w+='[^']*'/gi, '')
    .replace(/javascript:/gi, '')
    .trim()
}

/** Plain-text fallback for native when HTML cannot be rendered. */
export function htmlToPlainText(html: string): string {
  if (!html?.trim()) return ''

  return sanitizeListingHtml(html)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<\/li>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<\/h[1-6]>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

const LISTING_REVIEW_MARKERS = [
  /^\s*Quality\s*:/i,
  /\bImage Quality\s*:/i,
  /\bDescription Needs Rewrite\??\s*:/i,
  /\bData Issues Found\s*:/i,
  /\bTechnical metadata\b/i,
  /\bReviewer Notes\s*:/i,
  /\bReview Status\s*:/i,
]

function containsListingReviewMetadata(text: string): boolean {
  return LISTING_REVIEW_MARKERS.filter((marker) => marker.test(text)).length >= 2
}

function extractCustomerDescription(text: string): string {
  const completedDescription = [
    ...text.matchAll(/Review Status:\s*[\s\S]{0,120}?\bDescription\b\s*:?\s*/gi),
  ].at(-1)
  if (completedDescription?.index != null) {
    const description = text.slice(completedDescription.index + completedDescription[0].length).trim()
    if (description) return description
  }

  const explicitDescription = [...text.matchAll(/\bDescription\s*:\s*/gi)].at(-1)
  if (explicitDescription?.index != null) {
    const description = text.slice(explicitDescription.index + explicitDescription[0].length).trim()
    if (description) return description
  }

  const reviewerNotes = [...text.matchAll(/\bReviewer Notes\s*:\s*/gi)].at(-1)
  if (reviewerNotes?.index != null) {
    return text
      .slice(reviewerNotes.index + reviewerNotes[0].length)
      .replace(/\s+(?:Price listed as|Stock available|Review Status)\b[\s\S]*$/i, '')
      .trim()
  }

  return ''
}

function removeTrailingVariationSummary(text: string): string {
  return text
    .replace(
      /\s*\*?\s*Variations?\s*:\s*(?:Color|Size|Material|Style)\s*:[\s\S]*$/i,
      '',
    )
    .trim()
}

function splitFeatureParagraph(text: string): string[] {
  const parts: string[] = []
  const headingBoundary = /[.!?]\s+(?=[A-Z0-9][^.!?\n]{1,75}:\s)/g
  let start = 0
  let match: RegExpExecArray | null

  while ((match = headingBoundary.exec(text))) {
    const punctuationIndex = match.index + match[0].search(/[.!?]/)
    parts.push(text.slice(start, punctuationIndex + 1).trim())
    start = match.index + match[0].length
  }

  parts.push(text.slice(start).trim())
  return parts.filter(Boolean)
}

/** Clean contaminated listing copy and restore useful paragraph boundaries. */
export function cleanListingDescriptionText(value: string | null | undefined): string {
  if (!value?.trim()) return ''

  const plainText = htmlToPlainText(value)
  const hasReviewMetadata = containsListingReviewMetadata(plainText)
  const customerText = hasReviewMetadata ? extractCustomerDescription(plainText) : plainText
  const withoutVariationSummary = removeTrailingVariationSummary(customerText)

  if (!withoutVariationSummary) return ''

  return withoutVariationSummary
    .split(/\n{2,}/)
    .map((block) =>
      block
        .split(/\n+/)
        .map((line) => line.trim())
        .filter(Boolean)
        .flatMap((line) =>
          /^[-*•]\s+/.test(line) ? [line] : splitFeatureParagraph(line),
        )
        .join('\n'),
    )
    .filter(Boolean)
    .join('\n\n')
}

function escapeDescriptionText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function formatPlainListingDescription(text: string): string {
  const blocks = text.split(/\n{2,}/).filter(Boolean)
  const html: string[] = []

  for (const block of blocks) {
    const lines = block.split(/\n+/).map((line) => line.trim()).filter(Boolean)
    let index = 0

    while (index < lines.length) {
      if (/^[-*•]\s+/.test(lines[index])) {
        const items: string[] = []
        while (index < lines.length && /^[-*•]\s+/.test(lines[index])) {
          items.push(
            `<li>${escapeDescriptionText(lines[index].replace(/^[-*•]\s+/, ''))}</li>`,
          )
          index += 1
        }
        html.push(`<ul>${items.join('')}</ul>`)
        continue
      }

      const line = lines[index]
      const heading = line.match(/^([^:\n]{2,80}):\s+([\s\S]+)$/)
      if (heading) {
        html.push(
          `<p><strong>${escapeDescriptionText(heading[1])}:</strong> ${escapeDescriptionText(heading[2])}</p>`,
        )
      } else {
        html.push(`<p>${escapeDescriptionText(line)}</p>`)
      }
      index += 1
    }
  }

  return html.join('')
}

/** Format a listing description as safe, readable HTML for storefronts. */
export function formatListingDescription(value: string | null | undefined): string {
  if (!value?.trim()) return ''

  const plainText = htmlToPlainText(value)
  const hasReviewMetadata = containsListingReviewMetadata(plainText)
  const hasVariationSummary = removeTrailingVariationSummary(plainText) !== plainText
  const containsFormattedHtml =
    /<\/?(?:p|div|br|h[1-6]|ul|ol|li|strong|em|a|img)\b/i.test(value)

  if (containsFormattedHtml && !hasReviewMetadata && !hasVariationSummary) {
    return sanitizeListingHtml(value)
  }

  return formatPlainListingDescription(cleanListingDescriptionText(value))
}

/** Readable, metadata-free text for summaries, forms, and search previews. */
export function listingDescriptionToPlainText(value: string | null | undefined): string {
  return cleanListingDescriptionText(value)
}
