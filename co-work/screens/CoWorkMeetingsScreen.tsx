import { useRouter } from 'one'
import { AppState, Linking, Platform, type AppStateStatus } from 'react-native'
import { useCallback, useEffect, useState } from 'react'

import { AuthSignInFlow } from '~/components/auth/AuthSignInFlow'
import { AppPage, LAYOUT_STRETCH } from '~/components/layout/FullWidthLayout'
import { useAppToast } from '~/components/ui/useAppToast'
import {
  Button,
  Icons,
  ScreenState,
  Spinner,
  Text,
  XStack,
  YStack,
} from '~/components/ui/chrome'
import { CoWorkStatusPill } from '~/co-work/components/CoWorkUi'
import { CalendarConnectionsPanel } from '~/co-work/components/CalendarConnectionsPanel'
import { MeetingCalendarOnboardingSheet } from '~/co-work/components/MeetingCalendarOnboardingSheet'
import {
  dismissCalendarOnboarding,
  loadCalendarOnboardingDismissed,
  type CalendarOnboardingProvider,
} from '~/co-work/lib/meeting-calendar-onboarding'
import { meetingFeatureFlags } from '~/co-work/lib/meeting-feature-flags'
import { toUserFacingError } from '~/lib/errors/user-facing'
import { connectCalendarProvider } from '~/lib/calendar/connections'
import { MeetingCardOverflowMenu } from '~/co-work/components/MeetingCardOverflowMenu'
import {
  ensureMeetingMobilePermissions,
  meetingJoinMediaFromPermissions,
} from '~/co-work/lib/meeting-media-permissions'
import { openInstantMeetingSession } from '~/co-work/lib/instant-meeting-session'
import {
  formatMeetingCodeForDisplay,
  formatPersonalMeetingDisplayCode,
  loadPersonalMeetingCode,
  startOrReusePersonalMeeting,
} from '~/co-work/lib/meeting-pmi'
import { BRAND_NAME } from '~/config/brand'
import {
  fetchMeetingsByIds,
  fetchMyMeetings,
  formatMeetingCode,
  getMeetingAnchorAt,
  isPastMeeting,
  isUpcomingMeeting,
} from '~/co-work/lib/meetings'
import {
  downloadMeetingRecording,
  fetchAllHostRecordings,
  isPendingRecording,
  loadEndedMeetingRecordings,
  type HostRecordingEntry,
} from '~/co-work/lib/meeting-recording-download'
import { canEditOrCancelMeetingForUser } from '~/co-work/lib/meeting-role-permissions'
import { useCoWorkTheme } from '~/co-work/lib/theme'
import { formatMeetingInstantForViewer } from '~/lib/calendar/timezone'
import { navigateApp } from '~/lib/platform/navigate'
import { INVALIDATION_TOPICS } from '~/lib/cache/invalidation'
import { useAutoRefresh } from '~/lib/cache/useAutoRefresh'
import type { Meeting } from '~/co-work/lib/types'
import { coWorkRoutes } from '~/lib/routes'
import { useProfile } from '~/hooks/useProfile'
import { useQueryParam } from '~/hooks/useQueryParams'
import { getMeetingShareUrl } from '~/lib/share/urls'
import { copyShareLink } from '~/lib/share'

function formatWhen(meeting: Meeting) {
  const anchor = getMeetingAnchorAt(meeting)
  if (!anchor) return 'Time TBD'
  return formatMeetingInstantForViewer(anchor.toISOString())
}

function pastAnchor(meeting: Meeting): number {
  const at = Date.parse(meeting.started_at || meeting.ended_at || meeting.scheduled_at || meeting.created_at || '')
  return Number.isFinite(at) ? at : 0
}

function statusTone(status: Meeting['status']) {
  switch (status) {
    case 'active':
    case 'instant':
      return 'live' as const
    case 'scheduled':
      return 'brand' as const
    default:
      return 'brand' as const
  }
}

function isRejoinable(status: Meeting['status']) {
  return status !== 'cancelled'
}

function joinLabel(status: Meeting['status']) {
  if (status === 'active') return 'Join'
  if (status === 'ended') return 'Restart'
  return 'Start'
}

type TabKey = 'upcoming' | 'past' | 'pmi'

const PAST_MEETINGS_PAGE = 20

export function CoWorkMeetingsScreen() {
  const { ui } = useCoWorkTheme()
  const router = useRouter()
  const toast = useAppToast()
  const { user, profile, isAuthenticated, isLoading: profileLoading } = useProfile()
  const tab = useQueryParam('tab')
  const [activeTab, setActiveTab] = useState<TabKey>(tab === 'past' ? 'past' : 'upcoming')
  const [recordingsByMeeting, setRecordingsByMeeting] = useState<Record<string, HostRecordingEntry>>({})
  const [pastLimit, setPastLimit] = useState(PAST_MEETINGS_PAGE)
  const [recordedOnly, setRecordedOnly] = useState(false)
  useEffect(() => {
    if (tab === 'past') setActiveTab('past')
  }, [tab])
  const [meetings, setMeetings] = useState<Meeting[]>([])
  const [pastMeetings, setPastMeetings] = useState<Meeting[]>([])
  const [recordingBusyId, setRecordingBusyId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [calendarOnboardingOpen, setCalendarOnboardingOpen] = useState(false)
  const [calendarConnectBusy, setCalendarConnectBusy] = useState(false)

  const userId = user?.id ?? ''
  const [userPmi, setUserPmi] = useState(() => formatPersonalMeetingDisplayCode(userId))
  const [startingPmi, setStartingPmi] = useState(false)

  useEffect(() => {
    setUserPmi(formatPersonalMeetingDisplayCode(userId))
    if (!userId) return
    let active = true
    void loadPersonalMeetingCode(userId).then((code) => {
      if (active && code) setUserPmi(formatMeetingCodeForDisplay(code))
    })
    return () => {
      active = false
    }
  }, [userId])

  useEffect(() => {
    if (!isAuthenticated || !meetingFeatureFlags.calendarSync) return
    let cancelled = false
    void loadCalendarOnboardingDismissed().then((dismissed) => {
      if (!cancelled && !dismissed) setCalendarOnboardingOpen(true)
    })
    return () => {
      cancelled = true
    }
  }, [isAuthenticated])

  async function handleCalendarOnboardingConnect(provider: CalendarOnboardingProvider) {
    setCalendarConnectBusy(true)
    try {
      if (provider === 'device') {
        if (Platform.OS === 'ios') {
          await Linking.openURL('calshow:')
        } else if (Platform.OS === 'android') {
          await Linking.openURL(`content://com.android.calendar/time/${Date.now()}`)
        } else {
          toast.show('Use Google or Microsoft on web', {
            tone: 'info',
            message: 'Device calendar connects from the Sheconomy mobile app.',
          })
        }
      } else {
        await connectCalendarProvider(provider, '/co-work/meetings')
      }
      await dismissCalendarOnboarding()
      setCalendarOnboardingOpen(false)
    } catch (connectError) {
      toast.show('Could not connect calendar', {
        tone: 'danger',
        message: connectError instanceof Error ? connectError.message : 'Try again later.',
      })
    } finally {
      setCalendarConnectBusy(false)
    }
  }

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    if (!user) return
    if (!opts?.silent) {
      setLoading(true)
      setError(null)
    }
    try {
      const rows = await fetchMyMeetings(user.id)
      const now = Date.now()
      setMeetings(rows.filter((meeting) => isUpcomingMeeting(meeting, now)))
      const past = rows
        .filter((meeting) => isPastMeeting(meeting, now))
        .sort((left, right) => pastAnchor(right) - pastAnchor(left))
      setPastMeetings(past)
      const hostedPastIds = past.filter((meeting) => meeting.host_id === user.id).map((meeting) => meeting.id)
      void fetchAllHostRecordings(hostedPastIds, user.id)
        .then(async (byMeeting) => {
          const known = new Set(rows.map((meeting) => meeting.id))
          const missing = Object.keys(byMeeting).filter((id) => !known.has(id))
          if (missing.length > 0) {
            const extra = await fetchMeetingsByIds(missing).catch(() => [] as Meeting[])
            if (extra.length > 0) {
              setPastMeetings((current) =>
                [...current, ...extra.filter((meeting) => !current.some((row) => row.id === meeting.id))].sort(
                  (left, right) => pastAnchor(right) - pastAnchor(left),
                ),
              )
            }
          }
          setRecordingsByMeeting(byMeeting)
        })
        .catch(() => {})
    } catch (loadError) {
      if (!opts?.silent) {
        setError(toUserFacingError(loadError, 'Failed to load meetings'))
      }
    } finally {
      if (!opts?.silent) setLoading(false)
    }
  }, [user?.id])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    const onChange = (state: AppStateStatus) => {
      if (state === 'active') void load({ silent: true })
    }
    const sub = AppState.addEventListener('change', onChange)
    return () => sub.remove()
  }, [load])

  useAutoRefresh([INVALIDATION_TOPICS.coWorkMeetings], () => {
    void load({ silent: true })
  })

  if (profileLoading) {
    return (
      <YStack flex={1} alignItems="center" justifyContent="center" padding="$6">
        <Spinner size="large" />
      </YStack>
    )
  }

  if (!isAuthenticated || !user) {
    return (
      <AuthSignInFlow returnTo={String(coWorkRoutes.meetings)} />
    )
  }

  const ensurePersonalRoom = async () => {
    const hostLabel = profile?.full_name?.trim() || profile?.username?.trim() || BRAND_NAME
    const room = await startOrReusePersonalMeeting(userId, {
      title: `${hostLabel}'s Personal Meeting Room`,
      startNow: true,
    })
    setUserPmi(formatMeetingCodeForDisplay(room.meeting_code))
    return room
  }

  const recordedPast = pastMeetings.filter(
    (meeting) => meeting.host_id === user.id && recordingsByMeeting[meeting.id],
  )
  const visiblePast = recordedOnly && recordedPast.length > 0 ? recordedPast : pastMeetings

  const handleCopyPmi = async () => {
    const code = userPmi.replace(/\s/g, '')
    // Copy inside the tap so browsers keep clipboard access.
    const copied = await copyShareLink(getMeetingShareUrl(code))
    try {
      const room = await ensurePersonalRoom()
      const ok =
        room.meeting_code === code
          ? copied
          : await copyShareLink(getMeetingShareUrl(room.meeting_code))
      toast.show(ok ? 'PMI Link Copied to clipboard' : 'Could not copy your meeting link', {
        tone: ok ? 'success' : 'error',
      })
    } catch {
      toast.show('Could not copy your meeting link', { tone: 'error' })
    }
  }

  const handleStartPmi = async () => {
    if (startingPmi || !userId) return
    setStartingPmi(true)
    try {
      const perms = await ensureMeetingMobilePermissions({ requestNotifications: true })
      if (!perms.ok) {
        toast.show('Cannot join meeting', { tone: 'error', message: perms.message })
        return
      }
      const room = await ensurePersonalRoom()
      const media = meetingJoinMediaFromPermissions(perms)
      openInstantMeetingSession({
        code: room.meeting_code,
        meeting: room,
        autoJoin: true,
        audioEnabled: media.audioEnabled,
        videoEnabled: media.videoEnabled,
      })
    } catch (startError) {
      toast.show('Could not start meeting', {
        tone: 'error',
        message: toUserFacingError(startError, 'Please try again.'),
      })
    } finally {
      setStartingPmi(false)
    }
  }

  return (
    <AppPage
      scroll
      backgroundColor={ui.pageBg}
      paddingVertical="$6"
    >
      <YStack gap="$5" width="100%" {...LAYOUT_STRETCH}>
        {/* Header */}
        <XStack justifyContent="space-between" alignItems="center" flexWrap="wrap" gap="$3">
          <YStack gap="$1">
            <Text fontSize={28} fontWeight="800" color={ui.text} letterSpacing={-0.6}>
              Meetings
            </Text>
            <Text color={ui.textSecondary} fontSize={14} lineHeight={20}>
              View and manage upcoming schedules, PMI, and invitations
            </Text>
          </YStack>

          <Button
            tone="primary"
            backgroundColor={ui.brand}
            borderRadius={10}
            icon={<Icons.Plus size={16} color="#FFFFFF" />}
            onPress={() => router.push(coWorkRoutes.schedule as never)}
          >
            Schedule a Meeting
          </Button>
        </XStack>

        {/* Subtabs: Upcoming vs Personal Meeting Room */}
        <XStack
          gap="$2"
          flexWrap="wrap"
          borderBottomWidth={1}
          borderBottomColor={ui.borderSoft}
          paddingBottom="$1"
        >
          <Button
            tone={activeTab === 'upcoming' ? 'primary' : 'ghost'}
            backgroundColor={activeTab === 'upcoming' ? ui.brand : 'transparent'}
            color={activeTab === 'upcoming' ? '#FFFFFF' : ui.textSecondary}
            size="$3"
            borderRadius={8}
            onPress={() => setActiveTab('upcoming')}
          >
            Upcoming Meetings ({meetings.length})
          </Button>
          <Button
            tone={activeTab === 'past' ? 'primary' : 'ghost'}
            backgroundColor={activeTab === 'past' ? ui.brand : 'transparent'}
            color={activeTab === 'past' ? '#FFFFFF' : ui.textSecondary}
            size="$3"
            borderRadius={8}
            onPress={() => setActiveTab('past')}
          >
            Past Meetings ({pastMeetings.length})
          </Button>
          <Button
            tone={activeTab === 'pmi' ? 'primary' : 'ghost'}
            backgroundColor={activeTab === 'pmi' ? ui.brand : 'transparent'}
            color={activeTab === 'pmi' ? '#FFFFFF' : ui.textSecondary}
            size="$3"
            borderRadius={8}
            onPress={() => setActiveTab('pmi')}
          >
            Personal Meeting Room (PMI)
          </Button>
        </XStack>

        {activeTab === 'pmi' ? (
          /* PMI Section */
          <YStack
            backgroundColor={ui.surface}
            borderRadius={16}
            borderWidth={1}
            borderColor={ui.borderSoft}
            padding="$5"
            gap="$4"
            style={{
              boxShadow: '0 8px 24px rgba(0, 0, 0, 0.15)',
            }}
          >
            <YStack gap="$1">
              <Text fontSize={20} fontWeight="700" color={ui.text}>
                {profile?.full_name || 'My'} Personal Meeting Room
              </Text>
              <Text fontSize={13} color={ui.textSecondary}>
                Your dedicated virtual meeting space. Share this ID with colleagues for instant catch-ups.
              </Text>
            </YStack>

            <YStack
              backgroundColor={ui.surfaceElevated}
              borderRadius={12}
              borderWidth={1}
              borderColor={ui.borderSoft}
              padding="$4"
              gap="$3"
            >
              <XStack justifyContent="space-between" alignItems="center">
                <Text fontSize={13} color={ui.textSecondary}>Meeting ID</Text>
                <Text fontSize={16} fontWeight="800" color={ui.text} letterSpacing={1}>
                  {userPmi}
                </Text>
              </XStack>

              <XStack justifyContent="space-between" alignItems="center">
                <Text fontSize={13} color={ui.textSecondary}>Host</Text>
                <Text fontSize={14} fontWeight="600" color={ui.text}>
                  {profile?.full_name || profile?.username || 'You'}
                </Text>
              </XStack>

              <XStack justifyContent="space-between" alignItems="center">
                <Text fontSize={13} color={ui.textSecondary}>Access</Text>
                <Text fontSize={14} fontWeight="600" color={ui.text}>
                  Anyone with your link
                </Text>
              </XStack>
            </YStack>

            <XStack gap="$3" flexWrap="wrap">
              <Button
                tone="primary"
                backgroundColor={ui.brand}
                borderRadius={10}
                icon={<Icons.Video size={16} color="#FFFFFF" />}
                disabled={startingPmi}
                onPress={() => void handleStartPmi()}
              >
                Start Meeting
              </Button>
              <Button
                tone="outline"
                borderRadius={10}
                icon={<Icons.Copy size={16} color={ui.text} />}
                onPress={() => void handleCopyPmi()}
              >
                Copy Invitation
              </Button>
            </XStack>
          </YStack>
        ) : activeTab === 'past' ? (
          <YStack gap="$4">
            <ScreenState
              loading={loading}
              error={error}
              empty={!loading && pastMeetings.length === 0}
              emptyTitle="No past meetings"
              emptyMessage="Meetings you host or join appear here after they end, with recordings you can download."
              onRetry={() => void load()}
            />
            {recordedPast.length > 0 ? (
              <XStack gap="$2" flexWrap="wrap">
                {[
                  { value: false, label: 'All past meetings' },
                  { value: true, label: `With recordings (${recordedPast.length})` },
                ].map((option) => (
                  <Button
                    key={option.label}
                    size="$2"
                    borderRadius={999}
                    tone={recordedOnly === option.value ? 'primary' : 'outline'}
                    onPress={() => {
                      setRecordedOnly(option.value)
                      setPastLimit(PAST_MEETINGS_PAGE)
                    }}
                  >
                    {option.label}
                  </Button>
                ))}
              </XStack>
            ) : null}
            <YStack gap="$3">
              {visiblePast.slice(0, pastLimit).map((meeting) => {
                const recording = meeting.host_id === user.id ? recordingsByMeeting[meeting.id] : undefined
                const recordingPending = !!recording && isPendingRecording(recording.status)
                return (
                  <YStack
                    key={meeting.id}
                    gap="$3"
                    padding="$4"
                    borderRadius={14}
                    borderWidth={1}
                    borderColor={ui.borderSoft}
                    backgroundColor={ui.surface}
                  >
                    <XStack alignItems="flex-start" justifyContent="space-between" gap="$3">
                      <YStack flex={1} gap={4} minWidth={0}>
                        <Text fontSize={13} fontWeight="700" color={ui.brandLight}>
                          {pastAnchor(meeting)
                            ? formatMeetingInstantForViewer(new Date(pastAnchor(meeting)).toISOString())
                            : formatWhen(meeting)}
                        </Text>
                        <Text fontWeight="700" fontSize={16} color={ui.text} numberOfLines={2}>
                          {meeting.title}
                        </Text>
                        <Text fontSize={13} color={ui.textMuted} letterSpacing={0.5}>
                          Meeting ID: {formatMeetingCode(meeting.meeting_code)}
                        </Text>
                      </YStack>
                      <CoWorkStatusPill label="Ended" tone="brand" />
                    </XStack>
                    <XStack gap="$2" flexWrap="wrap" alignItems="center">
                      <Button
                        tone="outline"
                        size="$3"
                        borderRadius={10}
                        onPress={() => navigateApp(coWorkRoutes.meetingEnded(meeting.meeting_code))}
                      >
                        Meeting summary
                      </Button>
                      {recording ? (
                        <Button
                          tone="primary"
                          backgroundColor={ui.brand}
                          size="$3"
                          borderRadius={10}
                          disabled={recordingBusyId === meeting.id}
                          icon={<Icons.Download size={16} color="#FFFFFF" />}
                          onPress={() => {
                            void (async () => {
                              setRecordingBusyId(meeting.id)
                              try {
                                let entry = recording
                                if (entry.status !== 'ready') {
                                  const rows = await loadEndedMeetingRecordings({
                                    meetingId: meeting.id,
                                    roomName: meeting.room_id,
                                    meetingEnded: meeting.status === 'ended',
                                  })
                                  const next = rows.find((row) => row.status === 'ready') ?? rows.find((row) => row.id === entry.id)
                                  if (next) {
                                    entry = { id: next.id, status: String(next.status) }
                                    const updated = entry
                                    setRecordingsByMeeting((current) => {
                                      const copy = { ...current }
                                      if (updated.status === 'failed') delete copy[meeting.id]
                                      else copy[meeting.id] = updated
                                      return copy
                                    })
                                  }
                                  if (entry.status !== 'ready') {
                                    toast.show(
                                      entry.status === 'failed'
                                        ? 'This recording could not be saved'
                                        : 'Recording is still processing',
                                      { tone: 'info' },
                                    )
                                    return
                                  }
                                }
                                const failure = await downloadMeetingRecording(entry.id)
                                if (failure) toast.show(failure, { tone: 'error' })
                              } catch {
                                toast.show('Could not download recording', { tone: 'error' })
                              } finally {
                                setRecordingBusyId(null)
                              }
                            })()
                          }}
                        >
                          {recordingBusyId === meeting.id
                            ? 'Preparing…'
                            : recordingPending
                              ? 'Check recording'
                              : 'Download recording'}
                        </Button>
                      ) : null}
                    </XStack>
                  </YStack>
                )
              })}
                {visiblePast.length > pastLimit ? (
                  <Button
                    tone="outline"
                    size="$3"
                    borderRadius={10}
                    alignSelf="center"
                    onPress={() => setPastLimit((limit) => limit + PAST_MEETINGS_PAGE)}
                  >
                    Show more meetings
                  </Button>
                ) : null}
            </YStack>
          </YStack>
        ) : (
          /* Upcoming Meetings Tab */
          <YStack gap="$4">
            <CalendarConnectionsPanel redirectTo="/co-work/meetings" />

            <ScreenState
              loading={loading}
              error={error}
              empty={!loading && meetings.length === 0}
              emptyTitle="No upcoming meetings"
              emptyMessage="You don't have any scheduled meetings. Click below to schedule one."
              emptyActionLabel="Schedule Meeting"
              onEmptyAction={() => router.push(coWorkRoutes.schedule as never)}
              onRetry={() => void load()}
            />

            <YStack gap="$3">
              {meetings.map((meeting) => {
                const canManage = canEditOrCancelMeetingForUser({
                  userId: user.id,
                  hostId: meeting.host_id,
                  viewerRole: meeting.viewer_role,
                })
                return (
                  <YStack
                    key={meeting.id}
                    gap="$3"
                    padding="$4"
                    borderRadius={14}
                    borderWidth={1}
                    borderColor={ui.borderSoft}
                    backgroundColor={ui.surface}
                    style={{
                      boxShadow: '0 4px 16px rgba(0, 0, 0, 0.12)',
                    }}
                  >
                    <XStack alignItems="flex-start" justifyContent="space-between" gap="$3">
                      <YStack flex={1} gap={4} minWidth={0}>
                        <XStack alignItems="center" gap="$2">
                          <Icons.Clock size={14} color={ui.textMuted} />
                          <Text fontSize={13} fontWeight="700" color={ui.brandLight}>
                            {formatWhen(meeting)}
                          </Text>
                        </XStack>
                        <Text fontWeight="700" fontSize={16} color={ui.text} numberOfLines={2}>
                          {meeting.title}
                        </Text>
                        <Text fontSize={13} color={ui.textMuted} letterSpacing={0.5}>
                          Meeting ID: {formatMeetingCode(meeting.meeting_code)}
                          {canManage && meeting.viewer_role === 'co_host' ? ' · Co-host' : ''}
                        </Text>
                      </YStack>
                      <XStack alignItems="center" gap="$1.5" flexShrink={0}>
                        <CoWorkStatusPill
                          label={
                            meeting.status === 'instant' || meeting.status === 'active'
                              ? 'Live'
                              : meeting.status === 'scheduled'
                                ? 'Scheduled'
                                : meeting.status
                          }
                          tone={statusTone(meeting.status)}
                        />
                        <MeetingCardOverflowMenu
                          meeting={meeting}
                          userId={user.id}
                          onChanged={() => void load({ silent: true })}
                        />
                      </XStack>
                    </XStack>

                    <XStack gap="$2" flexWrap="wrap" alignItems="center">
                      {isRejoinable(meeting.status) ? (
                        <Button
                          tone="primary"
                          backgroundColor={ui.brand}
                          size="$3"
                          borderRadius={10}
                          icon={<Icons.Video size={16} color="#FFFFFF" />}
                          onPress={() => {
                            void (async () => {
                              const perms = await ensureMeetingMobilePermissions({
                                requestNotifications: true,
                              })
                              if (!perms.ok) {
                                toast.show('Cannot join meeting', {
                                  tone: 'error',
                                  message: perms.message,
                                })
                                return
                              }
                              const media = meetingJoinMediaFromPermissions(perms)
                              openInstantMeetingSession({
                                code: meeting.meeting_code,
                                meeting,
                                autoJoin: true,
                                audioEnabled: media.audioEnabled,
                                videoEnabled: media.videoEnabled,
                              })
                            })()
                          }}
                        >
                          {joinLabel(meeting.status)}
                        </Button>
                      ) : null}
                      <Button
                        tone="outline"
                        size="$3"
                        borderRadius={10}
                        onPress={() => navigateApp(coWorkRoutes.meeting(meeting.meeting_code))}
                      >
                        Meeting Details
                      </Button>
                    </XStack>
                  </YStack>
                )
              })}
            </YStack>
          </YStack>
        )}
      </YStack>

      <MeetingCalendarOnboardingSheet
        open={calendarOnboardingOpen}
        busy={calendarConnectBusy}
        onClose={() => {
          void dismissCalendarOnboarding()
          setCalendarOnboardingOpen(false)
        }}
        onConnect={handleCalendarOnboardingConnect}
      />
    </AppPage>
  )
}
