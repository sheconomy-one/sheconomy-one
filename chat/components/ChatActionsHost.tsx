import { lazy, Suspense } from 'react'
import { useRouter } from 'one'

import { closeNewChat, useNewChatOpen } from '~/chat/lib/chat-actions-store'
import { chatRoutes } from '~/lib/routes'
import { useSupabase } from '~/providers/SupabaseProvider'

const NewChatSheet = lazy(() =>
  import('~/chat/components/NewChatSheet').then((module) => ({
    default: module.NewChatSheet,
  })),
)

/**
 * Renders the shared "new chat" picker for the whole chat section so the bottom
 * tab (and any other trigger) can open it from any chat sub-route.
 */
export function ChatActionsHost() {
  const router = useRouter()
  const { user } = useSupabase()
  const open = useNewChatOpen()

  if (!user?.id || !open) return null

  return (
    <Suspense fallback={null}>
      <NewChatSheet
        open={open}
        onOpenChange={(next) => {
          if (!next) closeNewChat()
        }}
        currentUserId={user.id}
        onConversationReady={(id) => {
          closeNewChat()
          router.push(chatRoutes.conversation(id))
        }}
      />
    </Suspense>
  )
}
