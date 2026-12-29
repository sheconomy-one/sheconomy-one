export type NativeAudioTest = {
  startChime: () => void
  startMic: (handlers: {
    onLevel: (level: number) => void
    onPlayback: () => void
    onDone: () => void
    onError: (message: string) => void
  }) => void
  stop: () => void
}

/** Four-note chime as a mono 16-bit WAV, ending in silence so it can loop. */
export function buildChimeWav(sampleRate = 16000): Uint8Array {
  const notes = [523.25, 659.25, 783.99, 1046.5]
  const slot = Math.round(sampleRate * 0.6)
  const tone = Math.round(sampleRate * 0.45)
  const count = slot * notes.length
  const bytes = new Uint8Array(44 + count * 2)
  const view = new DataView(bytes.buffer)
  const ascii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i))
  }
  ascii(0, 'RIFF')
  view.setUint32(4, 36 + count * 2, true)
  ascii(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  ascii(36, 'data')
  view.setUint32(40, count * 2, true)
  notes.forEach((frequency, index) => {
    for (let i = 0; i < tone; i += 1) {
      const t = i / sampleRate
      const envelope = Math.min(1, t / 0.02) * (1 - i / tone) ** 2
      const sample = Math.sin(2 * Math.PI * frequency * t) * envelope * 0.35
      view.setInt16(44 + (index * slot + i) * 2, Math.round(sample * 32767), true)
    }
  })
  return bytes
}
