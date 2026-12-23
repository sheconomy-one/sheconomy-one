import { describe, expect, it } from 'vitest'

import { resolveAiRouteContext } from '~/lib/ai/context'
import {
  mergeSuggestionChips,
  rankAiSuggestions,
  rankTextSuggestions,
} from '~/lib/ai/learning'
import { localAiSuggestionChips } from '~/lib/ai/product-quick-tools'
import { localListingComposeSuggestions } from '~/commerce/lib/listing-compose-suggestions'

describe('SHERPA learning rank', () => {
  it('boosts suggestions the member already accepted', () => {
    expect(
      rankTextSuggestions(
        ['Thanks for sharing this.', 'Love this handmade detail.'],
        ['Love this handmade detail.'],
      )[0],
    ).toBe('Love this handmade detail.')
  })

  it('ranks tab chips by success and recent accepts', () => {
    const ranked = rankAiSuggestions(
      [
        {
          id: 'a',
          suggestion_text: 'Track order',
          suggestion_action: 'track',
          success_rate: 0.2,
          usage_count: 1,
          priority: 1,
        },
        {
          id: 'b',
          suggestion_text: 'Find sarees',
          suggestion_action: 'sarees',
          success_rate: 1,
          usage_count: 5,
          priority: 2,
        },
      ],
      ['Find sarees'],
    )
    expect(ranked[0]?.id).toBe('b')
  })

  it('merges remote and local chips without duplicates', () => {
    const merged = mergeSuggestionChips(
      [{ id: '1', suggestion_text: 'Write a post', suggestion_action: 'write' }],
      [{ id: 'local', suggestion_text: 'Write a post', suggestion_action: 'write again' }],
    )
    expect(merged).toHaveLength(1)
  })
})

describe('SHERPA tab and listing suggestions', () => {
  it('uses compose and listing context pages', () => {
    expect(resolveAiRouteContext('/community/create').contextPage).toBe('compose')
    expect(resolveAiRouteContext('/vendor/create-listing').contextPage).toBe('listings')
    expect(resolveAiRouteContext('/community/post/post-1').context.post_id).toBe('post-1')
    expect(resolveAiRouteContext('/community/jobs/job-1').context.job_id).toBe('job-1')
    expect(resolveAiRouteContext('/class/pottery-basics').context.program_slug).toBe('pottery-basics')
    expect(resolveAiRouteContext('/chat/chat-1').context.chat_id).toBe('chat-1')
    expect(resolveAiRouteContext('/co-work/meeting/ABC123').context.meeting_id).toBe('ABC123')
  })

  it('offers listing and compose local chips', () => {
    expect(localAiSuggestionChips('shop', 'listings').some((row) => /photo/i.test(row.suggestion_text))).toBe(
      true,
    )
    expect(localAiSuggestionChips('community', 'compose').some((row) => /post/i.test(row.suggestion_text))).toBe(
      true,
    )
    expect(localListingComposeSuggestions({ photoCount: 1 }).length).toBeGreaterThan(2)
  })
})
