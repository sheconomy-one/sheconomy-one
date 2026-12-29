import { useLocalSearchParams } from 'one'
import { useEffect, useState } from 'react'

import { openActiveCall, useActiveCall } from '~/chat/lib/active-call'
import type { CallType } from '~/chat/lib/calls'
import { AppErrorBoundary } from '~/components/AppErrorBoundary'
import { AuthSignInFlow } from '~/components/auth/AuthSignInFlow'
import { ScreenCenter, ScreenFill } from '~/components/layout/ScreenFill'
import { Spinner, Text } from '~/components/ui/chrome'
import { useAppBackNavigation } from '~/hooks/useAppBackNavigation'
import { chatRoutes } from '~/lib/routes'
import { maximizeGlobalSession, peekGlobalSession, useGlobalSession } from '~/lib/session/global-session'
import { useSupabase } from '~/providers/SupabaseProvider'

function readRouteParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? ''
  return value ?? ''
}

export default function ChatCallRoute() {
  const params = useLocalSearchParams<{
    code: string | string[]
    type?: string | string[]
    callId?: string | string[]
    ring?: string | string[]
  }>()
  const code = readRouteParam(params.code)
  const typeRaw = readRouteParam(params.type).toLowerCase()
  // Default to audio. Only treat as video when explicitly requested — missing
  // query params previously turned voice calls into video on some platforms.
  const callType: CallType = typeRaw === 'video' ? 'video' : 'audio'
  const callId = readRouteParam(params.callId) || undefined
  const needsAnswer = readRouteParam(params.ring) === '1'
  const { user, isLoading } = useSupabase()
  const active = useActiveCall()
  const session = useGlobalSession()
  const { goBack } = useAppBackNavigation()
  const userId = user?.id

  const [opened, setOpened] = useState(false)

  useEffect(() => {
    if (!userId || !code) return
    openActiveCall({ code, callType, callId, needsAnswer })
    setOpened(true)
    if (peekGlobalSession()?.kind === 'call') maximizeGlobalSession()
  }, [callId, callType, code, needsAnswer, userId])

  if (!userId) {
    if (isLoading) {
      return (
        <ScreenCenter backgroundColor="#0f0a0d">
          <Spinner size="large" color="white" />
        </ScreenCenter>
      )
    }
    return (
      <AppErrorBoundary scope="ChatCall">
        <AuthSignInFlow returnTo={String(chatRoutes.call(code, { type: callType, callId }))} />
      </AppErrorBoundary>
    )
  }

  const collapsed = session?.kind === 'call' && session.presentation !== 'fullscreen'
  return (
    <ScreenFill backgroundColor="#0f0a0d" alignItems="center" justifyContent="center" gap="$3">
      {(opened && !active) || collapsed ? (
        <>
          <Text color="#c9b6c1">{collapsed ? 'Call minimized' : 'Call ended'}</Text>
          <Text color="white" fontWeight="700" cursor="pointer" onPress={goBack}>
            Go back
          </Text>
        </>
      ) : null}
    </ScreenFill>
  )
}
