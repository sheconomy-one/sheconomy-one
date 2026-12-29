import { describe, expect, it } from 'vitest'

import {
  MEETING_SPEECH_HOLD_MS,
  MEETING_SPEECH_LEVEL,
  createMeetingVoiceGate,
  meetingPlaybackVolume,
  shouldTransmitMeetingMic,
  stepMeetingVoiceGate,
} from '~/co-work/lib/meeting-auto-mute'

describe('shouldTransmitMeetingMic', () => {
  const now = 10_000

  it('stays silent when the user muted', () => {
    expect(
      shouldTransmitMeetingMic({
        autoMute: true,
        userWantsMic: false,
        level: 0.8,
        lastSpeechAt: now,
        now,
      }),
    ).toBe(false)
  })

  it('transmits whenever the user wants the mic and auto mute is off', () => {
    expect(
      shouldTransmitMeetingMic({
        autoMute: false,
        userWantsMic: true,
        level: 0,
        lastSpeechAt: 0,
        now,
      }),
    ).toBe(true)
  })

  it('unmutes while speaking and holds briefly after speech stops', () => {
    expect(
      shouldTransmitMeetingMic({
        autoMute: true,
        userWantsMic: true,
        level: MEETING_SPEECH_LEVEL,
        lastSpeechAt: 0,
        now,
      }),
    ).toBe(true)
    expect(
      shouldTransmitMeetingMic({
        autoMute: true,
        userWantsMic: true,
        level: 0,
        lastSpeechAt: now - MEETING_SPEECH_HOLD_MS + 20,
        now,
      }),
    ).toBe(true)
    expect(
      shouldTransmitMeetingMic({
        autoMute: true,
        userWantsMic: true,
        level: 0,
        lastSpeechAt: now - MEETING_SPEECH_HOLD_MS - 1,
        now,
      }),
    ).toBe(false)
  })
  it('fails open when the microphone cannot be metered', () => {
    expect(
      shouldTransmitMeetingMic({
        autoMute: true,
        userWantsMic: true,
        level: 0,
        lastSpeechAt: 0,
        now,
        meterAvailable: false,
      }),
    ).toBe(true)
  })
})

describe('meeting voice gate', () => {
  it('opens on speech and closes after the hold window', () => {
    let gate = stepMeetingVoiceGate(createMeetingVoiceGate(), {
      level: 0.01,
      now: 10_000,
      remoteTalking: false,
    })
    expect(gate.open).toBe(false)
    gate = stepMeetingVoiceGate(gate, { level: 0.2, now: 10_150, remoteTalking: false })
    expect(gate.open).toBe(true)
    gate = stepMeetingVoiceGate(gate, {
      level: 0,
      now: 10_150 + MEETING_SPEECH_HOLD_MS + 1,
      remoteTalking: false,
    })
    expect(gate.open).toBe(false)
  })

  it('ignores quiet speaker leakage while someone else is talking', () => {
    const level = MEETING_SPEECH_LEVEL * 1.5
    const base = createMeetingVoiceGate()
    expect(stepMeetingVoiceGate(base, { level, now: 10_000, remoteTalking: true }).open).toBe(false)
    expect(stepMeetingVoiceGate(base, { level, now: 10_000, remoteTalking: false }).open).toBe(true)
  })

  it('eventually closes on steady background hum', () => {
    let gate = createMeetingVoiceGate()
    for (let i = 0; i < 400; i += 1) {
      gate = stepMeetingVoiceGate(gate, { level: 0.06, now: 10_000 + i * 150, remoteTalking: false })
    }
    expect(gate.open).toBe(false)
  })

  it('leaves playback headroom as more microphones open', () => {
    expect(meetingPlaybackVolume(0)).toBe(1)
    expect(meetingPlaybackVolume(1)).toBe(0.85)
    expect(meetingPlaybackVolume(4)).toBeLessThan(0.85)
    expect(meetingPlaybackVolume(50)).toBe(0.55)
  })
})
