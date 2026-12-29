import { lazy, Suspense } from 'react'
import { Platform } from 'react-native'

import { closeActiveCall, useActiveCall } from '~/chat/lib/active-call'
import { AppErrorBoundary } from '~/components/AppErrorBoundary'
import { YStack } from '~/components/ui/chrome'
import { useFullscreenOverlaySize } from '~/hooks/useFullscreenOverlaySize'
import { clearGlobalSession, useGlobalSession } from '~/lib/session/global-session'

const ChatCallScreen = lazy(() =>
  import('~/chat/screens/ChatCallScreen').then((module) => ({ default: module.ChatCallScreen })),
)

/** Keeps a live chat call connected while it is minimized to the floating bubble. */
export function ChatCallHost() {
  const call = useActiveCall()
  const session = useGlobalSession()
  const { width, height } = useFullscreenOverlaySize()
  if (!call) return null

  const collapsed =
    session?.kind === 'call' &&
    (session.presentation === 'minimized' || session.presentation === 'pip')
  const left = collapsed ? -Math.max(width, 1) * 1.2 : 0
  const web = Platform.OS === 'web'

  return (
    <YStack
      position={web ? ('fixed' as never) : 'absolute'}
      top={0}
      left={left}
      width={(web ? '100vw' : width) as never}
      height={(web ? '100dvh' : height) as never}
      zIndex={collapsed ? 1 : 96_000}
      pointerEvents={collapsed ? 'none' : 'auto'}
      overflow="hidden"
      backgroundColor="#0f0a0d"
      collapsable={false}
      style={
        web
          ? ({ position: 'fixed', top: 0, left, width: '100vw', height: '100dvh' } as const)
          : undefined
      }
      accessibilityElementsHidden={collapsed}
      importantForAccessibility={collapsed ? 'no-hide-descendants' : 'auto'}
    >
      <AppErrorBoundary
        scope="ChatCall"
        alwaysShowError
        onDismiss={() => {
          clearGlobalSession(call.code)
          closeActiveCall(call.code)
        }}
      >
        <Suspense fallback={null}>
          <ChatCallScreen key={call.code} {...call} />
        </Suspense>
      </AppErrorBoundary>
    </YStack>
  )
}
