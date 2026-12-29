import { describe, expect, it, beforeEach } from 'vitest'

import { clearScreenMemory, peekScreenMemory, writeScreenMemory } from '~/lib/cache/screen-memory'

describe('screen-memory', () => {
  beforeEach(() => {
    clearScreenMemory()
  })

  it('returns null until a snapshot is written', () => {
    expect(peekScreenMemory('screen:jobs:default')).toBeNull()
  })

  it('keeps the last snapshot across remounts', () => {
    writeScreenMemory('screen:jobs:default', { items: [{ id: 'job-1' }], page: 0, hasMore: false })
    expect(peekScreenMemory<{ items: Array<{ id: string }> }>('screen:jobs:default')?.items).toEqual([
      { id: 'job-1' },
    ])
  })
})
