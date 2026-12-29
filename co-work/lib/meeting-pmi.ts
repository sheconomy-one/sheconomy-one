import AsyncStorage from '@react-native-async-storage/async-storage'

import { createMeeting, fetchMeetingByCode } from '~/co-work/lib/meetings'
import type { CreateMeetingInput, Meeting } from '~/co-work/lib/types'

const pmiCodeKey = (userId: string) => `sheconomy.pmi.code.${userId}`

// Same alphabet as generate_meeting_code (no I, O, 0, 1).
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const PMI_ATTEMPTS = 4

/** Stable 9-character room code for a host, identical on every device. */
export function personalMeetingCode(userId: string, attempt = 0): string {
  const seed = `${String(userId || '').toLowerCase()}#${attempt}`
  let h1 = 0x811c9dc5
  let h2 = 0x01000193
  for (let i = 0; i < seed.length; i += 1) {
    const c = seed.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0
    h2 = Math.imul(h2 ^ c, 0x85ebca6b) >>> 0
  }
  let code = ''
  for (let i = 0; i < 9; i += 1) {
    h1 = Math.imul(h1 ^ (h1 >>> 15), 0x2c1b3c6d) >>> 0
    h2 = Math.imul(h2 ^ (h2 >>> 13), 0x297a2d39) >>> 0
    code += CODE_ALPHABET[((h1 ^ h2) >>> 0) % CODE_ALPHABET.length]
  }
  return code
}

export function formatMeetingCodeForDisplay(code: string): string {
  const plain = code.replace(/[\s-]/g, '').toUpperCase()
  return plain.length === 9 ? `${plain.slice(0, 3)} ${plain.slice(3, 6)} ${plain.slice(6)}` : code
}

/** Display-friendly PMI code derived from the user id (fallback when none stored). */
export function formatPersonalMeetingDisplayCode(userId: string): string {
  if (!userId) return ''
  return formatMeetingCodeForDisplay(personalMeetingCode(userId))
}

export async function loadStoredPmiMeetingCode(userId: string): Promise<string | null> {
  if (!userId) return null
  try {
    return (await AsyncStorage.getItem(pmiCodeKey(userId))) || null
  } catch {
    return null
  }
}

export async function saveStoredPmiMeetingCode(userId: string, meetingCode: string): Promise<void> {
  if (!userId || !meetingCode) return
  await AsyncStorage.setItem(pmiCodeKey(userId), meetingCode.replace(/\s/g, '').toUpperCase())
}

function isOwnOpenRoom(meeting: Meeting | null, hostId: string): meeting is Meeting {
  return !!meeting && meeting.host_id === hostId && meeting.status !== 'cancelled'
}

/** Find the host's personal room, or the free code to create it with. */
async function resolvePersonalRoom(
  hostId: string,
): Promise<{ meeting: Meeting | null; code: string | undefined }> {
  const stored = await loadStoredPmiMeetingCode(hostId)
  if (stored) {
    const existing = await fetchMeetingByCode(stored).catch(() => null)
    if (isOwnOpenRoom(existing, hostId)) return { meeting: existing, code: existing.meeting_code }
  }
  for (let attempt = 0; attempt < PMI_ATTEMPTS; attempt += 1) {
    const code = personalMeetingCode(hostId, attempt)
    const existing = await fetchMeetingByCode(code)
    if (!existing) return { meeting: null, code }
    if (isOwnOpenRoom(existing, hostId)) {
      await saveStoredPmiMeetingCode(hostId, existing.meeting_code)
      return { meeting: existing, code: existing.meeting_code }
    }
  }
  return { meeting: null, code: undefined }
}

/** The code to show for this host's personal room. */
export async function loadPersonalMeetingCode(hostId: string): Promise<string> {
  if (!hostId) return ''
  try {
    const { code } = await resolvePersonalRoom(hostId)
    return code ?? personalMeetingCode(hostId)
  } catch {
    return (await loadStoredPmiMeetingCode(hostId)) ?? personalMeetingCode(hostId)
  }
}

async function createPersonalRoom(
  hostId: string,
  code: string | undefined,
  input: CreateMeetingInput,
): Promise<Meeting> {
  let meeting: Meeting
  try {
    meeting = await createMeeting(hostId, { ...input, meetingCode: code })
  } catch (error) {
    // Another device may have created the same room a moment earlier.
    const raced = code ? await fetchMeetingByCode(code).catch(() => null) : null
    if (!isOwnOpenRoom(raced, hostId)) throw error
    meeting = raced
  }
  if (meeting.meeting_code) {
    await saveStoredPmiMeetingCode(hostId, meeting.meeting_code)
  }
  return meeting
}

/**
 * Start (or reopen) the host's personal meeting room.
 * Reuses the existing room when still owned by this host; otherwise creates one.
 */
export async function startOrReusePersonalMeeting(
  hostId: string,
  input: Omit<CreateMeetingInput, 'startNow'> & { startNow?: boolean },
): Promise<Meeting> {
  const { meeting: existing, code } = await resolvePersonalRoom(hostId)
  if (existing) return existing

  return createPersonalRoom(hostId, code, {
    ...input,
    startNow: input.startNow !== false,
    title: input.title || 'Personal Meeting Room',
    meetingOptions: {
      ...(input.meetingOptions ?? {}),
      layout: input.meetingOptions?.layout ?? 'grid',
    },
  })
}

/**
 * Schedule onto the host PMI (reuse stored room, or create one and bind the code).
 */
export async function scheduleOnPersonalMeeting(
  hostId: string,
  input: Omit<CreateMeetingInput, 'startNow'> & {
    scheduledAt: string
    scheduledEndAt: string
    timeZone: string
  },
): Promise<Meeting> {
  const { meeting: existing, code } = await resolvePersonalRoom(hostId)
  if (existing) {
    const { updateMeetingSchedule } = await import('~/co-work/lib/meetings')
    return updateMeetingSchedule(existing.id, {
      title: input.title || existing.title || 'Personal Meeting Room',
      description: input.description,
      scheduledAt: input.scheduledAt,
      scheduledEndAt: input.scheduledEndAt,
      timeZone: input.timeZone,
      maxParticipants: input.maxParticipants,
      isRecurring: input.isRecurring,
      repeat: input.repeat ?? null,
      securitySettings: input.securitySettings,
      meetingOptions: input.meetingOptions,
      invitees: input.invitees,
      convertToScheduled: existing.status === 'instant' || existing.status === 'ended',
    })
  }

  return createPersonalRoom(hostId, code, {
    ...input,
    startNow: false,
    title: input.title || 'Personal Meeting Room',
  })
}
