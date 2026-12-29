import { describe, expect, it } from 'vitest'

import { buildChimeWav } from '~/co-work/lib/audio-test-shared'

describe('buildChimeWav', () => {
  it('writes a valid PCM WAV chime', () => {
    const bytes = buildChimeWav(8000)
    const view = new DataView(bytes.buffer)
    expect(String.fromCharCode(...bytes.subarray(0, 4))).toBe('RIFF')
    expect(view.getUint32(40, true)).toBe(bytes.length - 44)
    let peak = 0
    for (let i = 44; i < bytes.length; i += 2) peak = Math.max(peak, Math.abs(view.getInt16(i, true)))
    expect(peak).toBeGreaterThan(1000)
    expect(peak).toBeLessThan(32767)
  })
})
