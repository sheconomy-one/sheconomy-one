/** Local mic level that counts as speech for auto mute. */
export const MEETING_SPEECH_LEVEL = 0.04

/** Keep transmitting this long after speech drops, so words are not clipped. */
export const MEETING_SPEECH_HOLD_MS = 1_400

/** While someone else talks, require a louder voice so leaked speaker audio stays gated. */
export const MEETING_REMOTE_TALK_THRESHOLD_SCALE = 2.2

export function shouldTransmitMeetingMic(input: {
  autoMute: boolean
  userWantsMic: boolean
  level: number
  lastSpeechAt: number
  now: number
  threshold?: number
  /** False when this device cannot meter the mic; never silence speech then. */
  meterAvailable?: boolean
}): boolean {
  if (!input.userWantsMic) return false
  if (!input.autoMute || input.meterAvailable === false) return true
  if (input.level >= (input.threshold ?? MEETING_SPEECH_LEVEL)) return true
  return input.now - input.lastSpeechAt < MEETING_SPEECH_HOLD_MS
}

export type MeetingVoiceGateState = {
  noiseFloor: number
  lastSpeechAt: number
  open: boolean
  sampledAt?: number
}

export function createMeetingVoiceGate(): MeetingVoiceGateState {
  return { noiseFloor: 0, lastSpeechAt: 0, open: false }
}

/** Scale a per-150ms smoothing factor to the real sample interval. */
function rate(perTick: number, elapsed: number): number {
  return 1 - (1 - perTick) ** (Math.min(elapsed, 1_000) / 150)
}

/**
 * Adaptive voice gate. The noise floor follows steady background sound, and
 * the opening threshold rises while remote participants are talking so echo
 * from the speaker does not reopen this microphone.
 */
export function stepMeetingVoiceGate(
  state: MeetingVoiceGateState,
  input: { level: number; now: number; remoteTalking: boolean },
): MeetingVoiceGateState {
  const base = Math.min(0.2, Math.max(MEETING_SPEECH_LEVEL, state.noiseFloor * 2.5))
  const threshold = state.open
    ? base * 0.7
    : input.remoteTalking
      ? base * MEETING_REMOTE_TALK_THRESHOLD_SCALE
      : base
  const speaking = input.level >= threshold
  const lastSpeechAt = speaking ? input.now : state.lastSpeechAt
  const open = speaking || input.now - lastSpeechAt < MEETING_SPEECH_HOLD_MS
  const elapsed = state.sampledAt ? Math.max(0, input.now - state.sampledAt) : 150
  let noiseFloor = state.noiseFloor
  if (input.level < noiseFloor) {
    noiseFloor += (input.level - noiseFloor) * rate(0.2, elapsed)
  } else if (!input.remoteTalking) {
    // Slow upward drift: steady hum eventually closes the gate, speech pauses pull it back.
    noiseFloor += (input.level - noiseFloor) * rate(speaking ? 0.01 : 0.05, elapsed)
  }
  return { noiseFloor, lastSpeechAt, open, sampledAt: input.now }
}

/** Headroom for the mixed remote audio so several open mics do not clip into distortion. */
export function meetingPlaybackVolume(liveRemoteAudio: number): number {
  if (liveRemoteAudio <= 1) return liveRemoteAudio === 1 ? 0.85 : 1
  return Math.max(0.55, 0.85 / Math.sqrt(liveRemoteAudio) + 0.15)
}
