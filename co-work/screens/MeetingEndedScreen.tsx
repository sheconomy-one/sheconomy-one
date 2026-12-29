import { useEffect, useState } from 'react'
import { useRouter } from 'one'

import {
  Button,
  Icons,
  ScrollView,
  Text,
  XStack,
  YStack,
} from '~/components/ui/chrome'
import { ScreenFill } from '~/components/layout/ScreenFill'
import { useCoWorkTheme } from '~/co-work/lib/theme'
import { requestNewMeetingSheet } from '~/co-work/lib/instant-meeting-session'
import { fetchMeetingByCode } from '~/co-work/lib/meetings'
import type { MeetingRecordingSummary } from '~/co-work/lib/meeting-recording-client'
import {
  downloadMeetingRecording,
  isPendingRecording,
  loadEndedMeetingRecordings,
} from '~/co-work/lib/meeting-recording-download'
import { recordingStatusLabel } from '~/co-work/lib/meeting-recording-status'
import { controlGradientStyle } from '~/lib/platform/crossStyles'
import { navigateApp } from '~/lib/platform/navigate'
import { coWorkRoutes } from '~/lib/routes'
import { useAppLayout } from '~/hooks/useAppLayout'
import { useProfile } from '~/hooks/useProfile'
import { useAppToast } from '~/components/ui/useAppToast'
import type { Meeting } from '~/co-work/lib/types'

type MeetingEndedScreenProps = {
  title?: string
  reason?: 'ended' | 'cancelled' | 'removed'
  /** ISO string when the meeting started — used to compute duration. */
  startedAt?: string | null
  /** Number of participants who attended. */
  participantCount?: number
  /** Whether to show a link to the recordings panel. */
  hasRecording?: boolean
  meetingCode?: string
  onDone: () => void
}

function formatDuration(startedAt: string | null | undefined, endedAt?: string | null): string | null {
  if (!startedAt) return null
  const end = endedAt ? new Date(endedAt).getTime() : Date.now()
  const ms = end - new Date(startedAt).getTime()
  if (ms <= 0) return null
  const totalSeconds = Math.floor(ms / 1000)
  const h = Math.floor(totalSeconds / 3600)
  const m = Math.floor((totalSeconds % 3600) / 60)
  const s = totalSeconds % 60
  if (h > 0) return `${h}h ${m}m`
  if (m > 0) return `${m}m ${s}s`
  return `${s}s`
}

/** Shown after the host ends the meeting — full Co-Work post-meeting summary. */
export function MeetingEndedScreen({
  title = 'Meeting ended',
  reason = 'ended',
  startedAt,
  participantCount,
  hasRecording,
  meetingCode,
  onDone,
}: MeetingEndedScreenProps) {
  const { ui: coworkUi, gradients: coworkGradients, shadows: coworkShadows } = useCoWorkTheme()
  const { safeTop, safeBottom } = useAppLayout()
  const router = useRouter()
  const toast = useAppToast()
  const { user } = useProfile()
  const [rating, setRating] = useState(0)
  const [ratingSaved, setRatingSaved] = useState(false)
  const [meeting, setMeeting] = useState<Meeting | null>(null)
  const [recordings, setRecordings] = useState<MeetingRecordingSummary[]>([])
  const [recordingBusy, setRecordingBusy] = useState(false)

  const isHost = !!user?.id && !!meeting && meeting.host_id === user.id
  const duration = startedAt
    ? formatDuration(startedAt, meeting?.ended_at)
    : meeting?.ended_at
      ? formatDuration(meeting.started_at, meeting.ended_at)
      : null
  const readyRecordings = recordings.filter((row) => row.status === 'ready')
  const readyRecording = readyRecordings[0]
  const pendingRecording = recordings.find((row) => isPendingRecording(row.status))
  const failedOnly = !readyRecording && !pendingRecording && recordings.length > 0
  const showRecording = hasRecording || recordings.length > 0

  useEffect(() => {
    if (!meetingCode) return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | null = null
    let attempts = 0

    const load = async () => {
      attempts += 1
      let again = false
      try {
        const row = await fetchMeetingByCode(meetingCode)
        if (cancelled || !row) return
        setMeeting(row)
        if (!user?.id || row.host_id !== user.id) return
        const next = await loadEndedMeetingRecordings({
          meetingId: row.id,
          roomName: row.room_id,
          meetingEnded: row.status === 'ended',
        })
        if (cancelled) return
        setRecordings(next)
        again =
          next.some((item) => isPendingRecording(item.status)) ||
          (!!hasRecording && next.length === 0) ||
          (attempts === 1 && row.status !== 'ended')
      } catch {
        again = true
      }
      if (!cancelled && again && attempts < 45) {
        timer = setTimeout(() => void load(), 4000)
      }
    }

    void load()
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [hasRecording, meetingCode, user?.id])

  async function handleDownload(recordingId: string) {
    if (recordingBusy) return
    setRecordingBusy(true)
    const failure = await downloadMeetingRecording(recordingId)
    setRecordingBusy(false)
    if (failure) toast.show(failure, { tone: 'danger' })
  }

  const subtitle =
    reason === 'cancelled'
      ? 'The meeting was cancelled by the host.'
      : reason === 'removed'
        ? 'You were removed from the meeting.'
        : 'The host has ended the meeting for all participants.'

  return (
    <ScreenFill
      flex={1}
      width="100%"
      height="100%"
      minHeight={0}
      backgroundColor={coworkUi.pageBg}
    >
      <ScrollView
        flex={1}
        width="100%"
        contentContainerStyle={{
          flexGrow: 1,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: 20,
          paddingTop: Math.max(safeTop, 20),
          paddingBottom: Math.max(safeBottom, 20),
        }}
      >
      <YStack
        gap="$5"
        width="100%"
        maxWidth={640}
        alignItems="center"
        padding="$6"
        borderRadius={24}
        borderWidth={1}
        borderColor={coworkUi.border}
        backgroundColor={coworkUi.surface}
        style={{
          boxShadow: coworkShadows.panel,
        }}
      >
        {/* Icon */}
        <YStack
          width={72}
          height={72}
          borderRadius={999}
          alignItems="center"
          justifyContent="center"
          backgroundColor="rgba(224, 30, 90, 0.12)"
          borderWidth={1}
          borderColor="rgba(224, 30, 90, 0.25)"
        >
          <Icons.Video size={30} color={coworkUi.brandLight} />
        </YStack>

        {/* Title + subtitle */}
        <YStack gap="$1.5" alignItems="center" width="100%">
          <Text
            fontSize={24}
            fontWeight="800"
            color={coworkUi.text}
            textAlign="center"
            letterSpacing={-0.4}
          >
            {meeting?.title || title}
          </Text>
          <Text
            fontSize={14}
            color={coworkUi.textSecondary}
            textAlign="center"
            lineHeight={22}
            width="100%"
          >
            {subtitle}
          </Text>
        </YStack>

        {/* Meeting summary stats */}
        {(duration || participantCount) ? (
          <XStack
            gap="$3"
            width="100%"
            backgroundColor={coworkUi.surfaceMuted}
            borderRadius={14}
            borderWidth={1}
            borderColor={coworkUi.borderSoft}
            padding="$4"
            justifyContent="center"
          >
            {duration ? (
              <YStack alignItems="center" gap={4} flex={1}>
                <XStack alignItems="center" gap="$1.5">
                  <Icons.Clock size={15} color={coworkUi.brandLight} />
                  <Text fontSize={20} fontWeight="800" color={coworkUi.text}>
                    {duration}
                  </Text>
                </XStack>
                <Text fontSize={11} color={coworkUi.textMuted} fontWeight="500">
                  Duration
                </Text>
              </YStack>
            ) : null}

            {duration && participantCount ? (
              <YStack width={1} backgroundColor={coworkUi.border} />
            ) : null}

            {participantCount ? (
              <YStack alignItems="center" gap={4} flex={1}>
                <XStack alignItems="center" gap="$1.5">
                  <Icons.Users size={15} color={coworkUi.brandLight} />
                  <Text fontSize={20} fontWeight="800" color={coworkUi.text}>
                    {participantCount}
                  </Text>
                </XStack>
                <Text fontSize={11} color={coworkUi.textMuted} fontWeight="500">
                  Participant{participantCount !== 1 ? 's' : ''}
                </Text>
              </YStack>
            ) : null}
          </XStack>
        ) : null}

        {/* Recording notice */}
        {showRecording ? (
          <XStack
            alignItems="center"
            gap="$2"
            backgroundColor="rgba(216, 27, 96, 0.08)"
            borderRadius={10}
            borderWidth={1}
            borderColor="rgba(216, 27, 96, 0.2)"
            paddingHorizontal="$3"
            paddingVertical="$2.5"
            width="100%"
          >
            <YStack
              width={26}
              height={26}
              borderRadius={999}
              backgroundColor="rgba(216, 27, 96, 0.15)"
              alignItems="center"
              justifyContent="center"
            >
              <YStack width={8} height={8} borderRadius={4} backgroundColor={coworkUi.danger} />
            </YStack>
            <YStack flex={1} gap={1}>
              <Text fontSize={13} fontWeight="700" color={coworkUi.text}>
                {readyRecording ? 'Recording ready' : failedOnly ? 'Recording unavailable' : 'Saving recording'}
              </Text>
              <Text fontSize={11} color={coworkUi.textSecondary}>
                {readyRecording
                  ? 'Download the cloud recording, or find it later under Past meetings.'
                  : pendingRecording
                    ? `${recordingStatusLabel(String(pendingRecording.status))}. Download appears when processing finishes.`
                    : failedOnly
                      ? 'This recording could not be saved.'
                      : 'The cloud recording will appear here shortly, and under Past meetings.'}
              </Text>
            </YStack>
          </XStack>
        ) : null}

        {/* Co-Work post-meeting quality feedback */}
        {reason === 'ended' ? (
          <YStack width="100%" gap="$2" alignItems="center">
            <Text fontSize={13} fontWeight="600" color={coworkUi.textSecondary}>
              {ratingSaved ? 'Thanks for your feedback' : 'How was the meeting quality?'}
            </Text>
            {!ratingSaved ? (
              <XStack gap="$2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <Button
                    key={star}
                    chromeless
                    circular
                    width={40}
                    height={40}
                    padding={0}
                    aria-label={`${star} star${star === 1 ? '' : 's'}`}
                    onPress={() => {
                      setRating(star)
                      setRatingSaved(true)
                    }}
                  >
                    <Icons.Star
                      size={22}
                      color={star <= rating ? '#F5C542' : coworkUi.textMuted}
                      fill={star <= rating ? '#F5C542' : 'transparent'}
                    />
                  </Button>
                ))}
              </XStack>
            ) : null}
          </YStack>
        ) : null}

        {/* Actions */}
        <YStack width="100%" gap="$3" paddingTop="$1">
          <Button
            tone="primary"
            size="$5"
            borderRadius={12}
            width="100%"
            icon={<Icons.Plus size={18} color="#fff" />}
            onPress={() => {
              requestNewMeetingSheet()
              router.push(coWorkRoutes.home as never)
            }}
            style={controlGradientStyle(coworkGradients.activeControl, coworkUi.brand)}
          >
            <Text fontSize={15} fontWeight="700" color="#fff">
              Start a New Meeting
            </Text>
          </Button>

          {isHost && readyRecordings.length > 0 ? (
            readyRecordings.map((row, index) => (
              <Button
                key={row.id}
                tone="outline"
                size="$5"
                borderRadius={12}
                width="100%"
                disabled={recordingBusy}
                borderColor="rgba(216, 27, 96, 0.35)"
                backgroundColor="rgba(216, 27, 96, 0.06)"
                icon={<Icons.Download size={16} color={coworkUi.brandLight} />}
                onPress={() => void handleDownload(row.id)}
              >
                <Text fontSize={15} fontWeight="600" color={coworkUi.brandLight}>
                  {recordingBusy
                    ? 'Preparing download…'
                    : readyRecordings.length > 1
                      ? `Download recording ${index + 1}`
                      : 'Download recording'}
                </Text>
              </Button>
            ))
          ) : isHost || showRecording ? (
            <Button
              tone="outline"
              size="$5"
              borderRadius={12}
              width="100%"
              borderColor="rgba(216, 27, 96, 0.35)"
              backgroundColor="rgba(216, 27, 96, 0.06)"
              icon={<Icons.Video size={16} color={coworkUi.brandLight} />}
              onPress={() => navigateApp(`${coWorkRoutes.meetings}?tab=past` as never)}
            >
              <Text fontSize={15} fontWeight="600" color={coworkUi.brandLight}>
                View past meetings
              </Text>
            </Button>
          ) : null}

          <Button
            tone="outline"
            size="$5"
            borderRadius={12}
            width="100%"
            borderColor={coworkUi.border}
            backgroundColor={coworkUi.surface}
            onPress={onDone}
          >
            <Text fontSize={15} fontWeight="600" color={coworkUi.text}>
              Return to Home
            </Text>
          </Button>
        </YStack>
      </YStack>
      </ScrollView>
    </ScreenFill>
  )
}
