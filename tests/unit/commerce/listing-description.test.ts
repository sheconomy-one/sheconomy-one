import { describe, expect, it } from 'vitest'

import {
  cleanListingDescriptionText,
  formatListingDescription,
  listingDescriptionToPlainText,
} from '~/commerce/lib/listing-html'

const contaminatedDescription = [
  'Quality: Good Image Quality: Good Description Needs Rewrite?: Yes Data Issues Found: Customer tags contain internal database tracking metadata.',
  'Technical metadata lists dimension unit erroneously.',
  'Reviewer Notes: Elegant black cotton shirt dress with floral embroidery. Price listed as ₹1,250. Stock available: 10 units.',
  'Review Status: Completed Description Elevate your everyday wardrobe with this embroidered cotton shirt dress.',
  '100% Premium Cotton Fabric: Made from lightweight, breathable cotton.',
  'Delicate Floral Embroidery: Features intricate needlework.',
  '* Variations: Color: Black | Size: S, M, L, XL',
].join(' ')

describe('listing description formatting', () => {
  it('removes review metadata and trailing variant dumps from customer-facing copy', () => {
    const text = cleanListingDescriptionText(contaminatedDescription)

    expect(text).toContain('Elevate your everyday wardrobe')
    expect(text).toContain('100% Premium Cotton Fabric:')
    expect(text).not.toContain('Quality:')
    expect(text).not.toContain('Reviewer Notes:')
    expect(text).not.toContain('Variations:')
  })

  it('formats feature headings into readable paragraphs', () => {
    const html = formatListingDescription(contaminatedDescription)

    expect(html).toContain('<p>Elevate your everyday wardrobe')
    expect(html).toContain('<strong>100% Premium Cotton Fabric:</strong>')
    expect(html).toContain('<strong>Delicate Floral Embroidery:</strong>')
    expect(html).not.toContain('Data Issues Found')
  })

  it('extracts the customer copy when review notes are separated by HTML blocks', () => {
    const html = formatListingDescription(
      '<p>Quality: Good</p><p>Data Issues Found: None</p><p>Review Status: Completed</p><p>Description</p><p>A hand-stitched cotton tunic for daily wear.</p>',
    )

    expect(html).toBe('<p>A hand-stitched cotton tunic for daily wear.</p>')
  })

  it('keeps existing rich HTML and formats plain feature lists', () => {
    expect(formatListingDescription('<p>Soft <strong>cotton</strong></p>')).toBe(
      '<p>Soft <strong>cotton</strong></p>',
    )
    expect(formatListingDescription('Made by hand.\n\n- Soft cotton\n- Floral embroidery')).toContain(
      '<ul><li>Soft cotton</li><li>Floral embroidery</li></ul>',
    )
  })

  it('provides cleaned plain text for listing summaries and edit forms', () => {
    expect(listingDescriptionToPlainText(contaminatedDescription)).not.toContain('Review Status:')
    expect(listingDescriptionToPlainText('First paragraph.\n\nSecond paragraph.')).toBe(
      'First paragraph.\n\nSecond paragraph.',
    )
  })
})
