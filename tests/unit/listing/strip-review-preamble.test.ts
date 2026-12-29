import { describe, expect, it } from 'vitest'

import { stripInternalListingReviewNotes } from '../../../lib/listing/listing.utils'

describe('stripInternalListingReviewNotes', () => {
  it('removes catalog QA notes and keeps the shopper description', () => {
    const raw = [
      'Quality: Needs Improvement',
      '',
      'Image Quality: Good',
      '',
      'Description Needs Rewrite?: Yes',
      '',
      'Data Issues Found: Customer tags contain internal database tracking metadata.',
      '',
      'Reviewer Notes: Internal summary that shoppers should not see.',
      '',
      'Review Status: Completed',
      '',
      'Description',
      'Bring a vibrant splash of natural color to your table.',
    ].join('\n')

    expect(stripInternalListingReviewNotes(raw)).toBe(
      'Bring a vibrant splash of natural color to your table.',
    )
  })

  it('leaves ordinary descriptions unchanged', () => {
    const raw = 'Hand-woven Sabai grass bowl and basket set.'
    expect(stripInternalListingReviewNotes(raw)).toBe(raw)
  })
})
