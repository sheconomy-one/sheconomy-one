import { lazy, Suspense } from 'react'

import { SoftLoadFallback } from '~/components/brand/SoftLoadFallback'

const LazyChatScreen = lazy(() =>
  import('~/chat/screens/ChatScreen').then((module) => ({
    default: module.ChatScreen,
  })),
)

export default function ChatGroupsRoute() {
  return (
    <Suspense fallback={<SoftLoadFallback />}>
      <LazyChatScreen filter="groups" />
    </Suspense>
  )
}
