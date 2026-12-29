import { Platform } from 'react-native'

import {
  downloadMeetingRecordingUrl,
  fetchMeetingRecordingStatus,
  listMeetingRecordings,
  stopCloudRecording,
  type MeetingRecordingSummary,
} from '~/co-work/lib/meeting-recording-client'
import { isActiveRecordingStatus } from '~/co-work/lib/meeting-recording-status'
import { openExternalUrl } from '~/lib/platform/openUrl'
import { supabase } from '~/lib/supabase'

export type HostRecordingEntry = { id: string; status: string }

export function isPendingRecording(status: string | null | undefined): boolean {
  return status === 'processing' || isActiveRecordingStatus(status)
}

/** Newest usable recording per hosted meeting, keyed by meeting id. */
export async function fetchHostRecordingsByMeeting(
  meetingIds: string[],
): Promise<Record<string, HostRecordingEntry>> {
  const chunks: string[][] = []
  for (let i = 0; i < meetingIds.length; i += 80) chunks.push(meetingIds.slice(i, i + 80))
  const results = await Promise.all(
    chunks.map(async (ids) => {
      const { data } = await supabase
        .from('meeting_recordings')
        .select('id, meeting_id, status, created_at')
        .in('meeting_id', ids)
        .neq('status', 'failed')
        .order('created_at', { ascending: false })
      return (data ?? []) as { id: string; meeting_id: string; status: string }[]
    }),
  )
  const out: Record<string, HostRecordingEntry> = {}
  for (const row of results.flat()) {
    const current = out[row.meeting_id]
    if (current && (current.status === 'ready' || row.status !== 'ready')) continue
    out[row.meeting_id] = { id: row.id, status: row.status }
  }
  return out
}

const OLDER_RECORDINGS_LIMIT = 100

/** Recordings for the listed meetings plus any older recordings this host made. */
export async function fetchAllHostRecordings(
  meetingIds: string[],
  hostId: string,
): Promise<Record<string, HostRecordingEntry>> {
  const [listed, own] = await Promise.all([
    fetchHostRecordingsByMeeting(meetingIds),
    supabase
      .from('meeting_recordings')
      .select('id, meeting_id, status')
      .eq('host_id', hostId)
      .neq('status', 'failed')
      .order('created_at', { ascending: false })
      .limit(OLDER_RECORDINGS_LIMIT),
  ])
  const known = new Set(meetingIds)
  for (const row of (own.data ?? []) as { id: string; meeting_id: string; status: string }[]) {
    if (known.has(row.meeting_id)) continue
    const current = listed[row.meeting_id]
    if (current && (current.status === 'ready' || row.status !== 'ready')) continue
    listed[row.meeting_id] = { id: row.id, status: row.status }
  }
  return listed
}

/**
 * Recordings for a finished meeting. A recorder left running is stopped, and
 * in-flight jobs are reconciled so a dead job does not stay "processing".
 */
export async function loadEndedMeetingRecordings(input: {
  meetingId: string
  roomName?: string | null
  meetingEnded: boolean
}): Promise<MeetingRecordingSummary[]> {
  const listed = await listMeetingRecordings(input.meetingId)
  const rows = listed.recordings ?? []
  const pending = rows.find((row) => isPendingRecording(row.status))
  if (!pending) return rows
  if (input.meetingEnded && isActiveRecordingStatus(pending.status) && input.roomName) {
    await stopCloudRecording({
      meetingId: input.meetingId,
      roomName: input.roomName,
      recordingId: pending.id,
    }).catch(() => null)
  }
  const reconciled = await fetchMeetingRecordingStatus({
    meetingId: input.meetingId,
    recordingId: pending.id,
    reconcile: true,
  }).catch(() => null)
  const status = reconciled?.ok ? reconciled.recording?.status : null
  if (!status || status === pending.status) return rows
  return rows.map((row) => (row.id === pending.id ? { ...row, status } : row))
}

/** Start the MP4 download. Resolves an error message, or null on success. */
export async function downloadMeetingRecording(recordingId: string): Promise<string | null> {
  try {
    const result = await downloadMeetingRecordingUrl(recordingId)
    if (!result.ok || !result.downloadUrl) {
      return result.error || 'Could not prepare the recording download.'
    }
    const url = result.downloadUrl
    // Browsers block tabs opened after a network wait; an attachment link downloads in place.
    if (Platform.OS === 'web' && typeof document !== 'undefined' && /[?&]download=/.test(url)) {
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.rel = 'noopener'
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      return null
    }
    return (await openExternalUrl(url)) ? null : 'Could not open the recording download.'
  } catch {
    return 'Could not download the recording. Please try again.'
  }
}
