import { describe, expect, it, vi } from 'vitest'

vi.mock('~/lib/cache/invalidation', () => ({
  INVALIDATION_TOPICS: { communityJobs: 'community-jobs' },
  invalidateCache: vi.fn(),
}))

vi.mock('~/lib/supabase/client', () => ({
  supabase: {},
}))

import {
  formatExperienceLabel,
  formatJobTypeLabel,
  toDbExperienceLevel,
  toDbJobType,
} from '~/community/lib/jobs'

describe('job enum mapping', () => {
  it('maps create-form labels onto jobs table check values', () => {
    expect(toDbJobType('Full-time')).toBe('full-time')
    expect(toDbJobType('Part-time')).toBe('part-time')
    expect(toDbJobType('Contract')).toBe('contract')
    expect(toDbJobType('Internship')).toBe('internship')
    expect(toDbJobType('Freelance')).toBe('contract')
    expect(toDbExperienceLevel('Entry level')).toBe('entry')
    expect(toDbExperienceLevel('Associate')).toBe('mid')
    expect(toDbExperienceLevel('Mid-Senior')).toBe('senior')
    expect(toDbExperienceLevel('Director')).toBe('senior')
    expect(toDbExperienceLevel('Executive')).toBe('executive')
  })

  it('keeps already-legal database values and displays human labels', () => {
    expect(toDbJobType('full-time')).toBe('full-time')
    expect(toDbExperienceLevel('senior')).toBe('senior')
    expect(formatJobTypeLabel('full-time')).toBe('Full-time')
    expect(formatExperienceLabel('entry')).toBe('Entry level')
    expect(formatExperienceLabel('senior')).toBe('Mid-Senior')
  })
})
