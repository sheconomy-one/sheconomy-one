import { useRouter } from 'one'
import { AppLink } from '~/components/navigation/AppLink'
import { useEffect, useMemo } from 'react'

import { CoWorkStatusPill } from '~/co-work/components/CoWorkUi'
import { MeetingCalendarIconButton } from '~/co-work/components/MeetingCalendarIconButton'
import { MeetingCardOverflowMenu } from '~/co-work/components/MeetingCardOverflowMenu'
import { fetchMyMeetings, formatMeetingCode, isUpcomingMeeting } from '~/co-work/lib/meetings'
import { displayOccurrence } from '~/co-work/lib/meeting-studio'
import { recordMeetingCode } from '~/co-work/lib/recent-meeting-codes'
import { coworkGlassStyle, useCoWorkTheme } from '~/co-work/lib/theme'
import type { Meeting } from '~/co-work/lib/types'
import { useAppToast } from '~/components/ui/useAppToast'
import {
  Button,
  Icons,
  Spinner,
  Text,
  XStack,
  YStack,
} from '~/components/ui/chrome'
import { HorizontalScrollRow } from '~/components/layout/HorizontalScrollRow'
import { addMeetingToDeviceCalendar } from '~/lib/calendar/device-calendar'
import { formatMeetingInstantForViewer } from '~/lib/calendar/timezone'
import { coworkBoxShadow } from '~/lib/platform/crossStyles'
import { coWorkRoutes } from '~/lib/routes'
import { useSupabase } from '~/providers/SupabaseProvider'
import { CACHE_KEYS } from '~/lib/bootstrap/cache-keys'
import { useCachedQuery } from '~/hooks/useCachedQuery'
import { INVALIDATION_TOPICS } from '~/lib/cache/invalidation'

function formatWhen(meeting: Meeting) {
  const shown = displayOccurrence(meeting)
  const raw = shown.startsAt ?? meeting.started_at ?? meeting.created_at
  if (!raw) return 'Time TBD'
  return formatMeetingInstantForViewer(raw)
}

/** Upcoming meetings on Co-Work home (hosted + co-hosted + invited) — web + native. */
export function UpcomingMeetingsStrip({
  refreshKey = 0,
}: {
  /** Increment to force a reload (e.g. pull-to-refresh). */
  refreshKey?: number
}) {
  const { ui: coworkUi, shadows: coworkShadows } = useCoWorkTheme()
  const { user, isLoading: authLoading } = useSupabase()
  const router = useRouter()
  const toast = useAppToast()
  const { data, isLoading: loading, refresh } = useCachedQuery<Meeting[]>({
    cacheKey: user ? CACHE_KEYS.coWorkUpcoming(user.id) : null,
    watchKeys: [INVALIDATION_TOPICS.coWorkMeetings],
    enabled: !!user,
    fetcher: async () => {
      if (!user) return []
      const rows = await fetchMyMeetings(user.id)
      const now = Date.now()
      return rows.filter((m) => isUpcomingMeeting(m, now)).slice(0, 6)
    },
  })
  const meetings = useMemo(() => data ?? [], [data])

  useEffect(() => {
    if (refreshKey > 0) void refresh()
  }, [refreshKey, refresh])

  async function addToCalendar(meeting: Meeting) {
    const result = await addMeetingToDeviceCalendar(meeting)
    if (result === 'cancelled') return
    toast.show(
      result === 'saved' || result === 'opened'
        ? 'Meeting added to calendar'
        : result === 'shared'
          ? 'Calendar event ready'
          : 'Could not open calendar',
      {
        tone: result === 'saved' || result === 'opened' || result === 'shared' ? 'success' : 'danger',
      },
    )
  }

  if (!user && authLoading) return null

  if (!user) {
    return (
      <YStack
        gap="$3"
        width="100%"
        padding="$4"
        borderRadius={coworkUi.radius.card}
        borderWidth={1}
        borderColor={coworkUi.glassBorder}
        style={coworkGlassStyle(coworkUi, true)}
      >
        <Text fontWeight="800" fontSize={18} color={coworkUi.text} letterSpacing={-0.3}>
          Meet, plan, and work together
        </Text>
        <Text color={coworkUi.textSecondary} fontSize={14}>
          Join any meeting with an ID or invite link. Sign in to host your own calls, schedule
          sessions, and see your upcoming meetings here.
        </Text>
        <XStack gap="$2" flexWrap="wrap">
          <Button
            tone="primary"
            size="$3"
            borderRadius={999}
            onPress={() =>
              router.push(
                `/auth/sign-in?returnTo=${encodeURIComponent(String(coWorkRoutes.home))}` as never,
              )
            }
          >
            Sign in to host
          </Button>
          <Button
            tone="outline"
            size="$3"
            borderRadius={999}
            onPress={() => router.push(coWorkRoutes.join)}
          >
            Join with an ID
          </Button>
        </XStack>
      </YStack>
    )
  }

  return (
    <YStack gap="$3" width="100%">
      <XStack alignItems="center" justifyContent="space-between" gap="$2">
        <Text fontWeight="800" fontSize={18} color={coworkUi.text} letterSpacing={-0.3}>
          Your upcoming meetings
        </Text>
        <AppLink href={coWorkRoutes.meetings} asChild>
          <Text fontSize={13} fontWeight="600" color={coworkUi.brandLight} cursor="pointer">
            See all
          </Text>
        </AppLink>
      </XStack>

      {loading ? (
        <XStack paddingVertical="$3">
          <Spinner size="small" color={coworkUi.brandLight} />
        </XStack>
      ) : meetings.length === 0 ? (
        <YStack
          gap="$2"
          padding="$4"
          borderRadius={coworkUi.radius.card}
          borderWidth={1}
          borderColor={coworkUi.glassBorder}
          style={coworkGlassStyle(coworkUi, true)}
        >
          <Text color={coworkUi.textSecondary} fontSize={14}>
            No meetings yet. Schedule one or start an instant session.
          </Text>
          <XStack gap="$2" flexWrap="wrap">
            <AppLink href={coWorkRoutes.schedule} asChild>
              <Button tone="primary" size="$3" borderRadius={999}>
                Schedule
              </Button>
            </AppLink>
          </XStack>
        </YStack>
      ) : (
        <HorizontalScrollRow gap="$3">
          {meetings.map((meeting) => (
            <YStack
              key={meeting.id}
              width={280}
              gap="$2"
              padding="$4"
              borderRadius={coworkUi.radius.card}
              borderWidth={1}
              borderColor={coworkUi.glassBorder}
              style={{
                ...coworkGlassStyle(coworkUi, true),
                ...coworkBoxShadow(coworkShadows, 'card'),
              }}
            >
              <XStack alignItems="center" justifyContent="space-between" gap="$2">
                <CoWorkStatusPill
                  tone={
                    meeting.status === 'active' || meeting.status === 'instant' ? 'live' : 'brand'
                  }
                  label={meeting.status}
                />
                <MeetingCardOverflowMenu
                  meeting={meeting}
                  userId={user.id}
                  onChanged={() => void refresh()}
                />
              </XStack>
              <Text fontWeight="800" fontSize={15} color={coworkUi.text} numberOfLines={2}>
                {displayOccurrence(meeting).title}
              </Text>
              <Text fontSize={12} color={coworkUi.textSecondary} numberOfLines={1}>
                {formatWhen(meeting)}
              </Text>
              <Text fontSize={12} fontWeight="600" color={coworkUi.textMuted}>
                Code {formatMeetingCode(meeting.meeting_code)}
              </Text>
              <XStack gap="$2" alignItems="center" flexWrap="wrap">
                <MeetingCalendarIconButton onPress={() => void addToCalendar(meeting)} />
                <Button
                  tone="primary"
                  size="$3"
                  borderRadius={999}
                  flex={1}
                  minWidth={120}
                  icon={<Icons.Video size={15} color="white" />}
                  onPress={() => {
                    recordMeetingCode(meeting.meeting_code)
                    router.push(coWorkRoutes.meeting(meeting.meeting_code))
                  }}
                >
                  Open
                </Button>
              </XStack>
            </YStack>
          ))}
        </HorizontalScrollRow>
      )}
    </YStack>
  )
}
