import { describe, expect, it } from 'vitest'

import {
  isCatalogStyleSherpaAnswer,
  isUsableLiveSherpaChat,
  wantsSherpaCapabilityOverview,
} from '~/lib/ai/live-chat'

describe('SHErpa live chat guards', () => {
  it('detects buyer and seller capability questions', () => {
    expect(wantsSherpaCapabilityOverview('What can you help a buyer and a seller do')).toBe(true)
    expect(wantsSherpaCapabilityOverview('track my order')).toBe(false)
  })

  it('rejects the owned-host catalog dump', () => {
    const dump =
      "Here's a close match from the catalog On Embroidered kurta paint: Best seller Price -850free shipping"
    expect(isCatalogStyleSherpaAnswer(dump)).toBe(true)
    expect(
      isUsableLiveSherpaChat(
        { sessionId: 'session-1', answer: dump },
        'What can you help a buyer and a seller do',
      ),
    ).toBe(false)
  })

  it('accepts a live buyer and seller answer', () => {
    expect(
      isUsableLiveSherpaChat(
        {
          sessionId: 'session-1',
          answer:
            'Buyers can search, add to cart, and track orders. Sellers can manage listings, shop orders, and payouts from Manage shop.',
        },
        'What can you help a buyer and a seller do',
      ),
    ).toBe(true)
  })
})
