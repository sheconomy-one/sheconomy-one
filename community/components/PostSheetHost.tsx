import {
  createContext,
  lazy,
  Suspense,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

import type { CommunityPost } from '~/community/lib/community'
import type { usePostEngagement } from '~/community/hooks/usePostEngagement'

const PostActionSheets = lazy(() =>
  import('~/community/components/PostActionSheets').then((module) => ({
    default: module.PostActionSheets,
  })),
)

type Engagement = ReturnType<typeof usePostEngagement>

export type PostSheetSession = {
  post: CommunityPost
  engagement: Engagement
  sponsoredCampaignId?: string
  onPostUpdated?: (postId: string, patch: Partial<CommunityPost>) => void
  onPostDeleted?: (postId: string) => void
}

type PostSheetHostValue = {
  present: (session: PostSheetSession) => void
  dismiss: (postId: string) => void
}

const PostSheetHostContext = createContext<PostSheetHostValue | null>(null)

/**
 * FlashList teleports Tamagui sheets from inside a recycled cell, and presses
 * inside those sheets miss. Host the open sheet above the list instead.
 */
export function PostSheetHostProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<PostSheetSession | null>(null)

  const present = useCallback((next: PostSheetSession) => {
    setSession(next)
  }, [])

  const dismiss = useCallback((postId: string) => {
    setSession((current) => (current?.post.id === postId ? null : current))
  }, [])

  const value = useMemo(() => ({ present, dismiss }), [dismiss, present])

  return (
    <PostSheetHostContext.Provider value={value}>
      {children}
      {session?.engagement.activeSheet ? (
        <Suspense fallback={null}>
          <PostActionSheets
            post={session.post}
            engagement={session.engagement}
            sponsoredCampaignId={session.sponsoredCampaignId}
            onPostUpdated={session.onPostUpdated}
            onPostDeleted={(postId) => {
              session.onPostDeleted?.(postId)
              setSession(null)
            }}
          />
        </Suspense>
      ) : null}
    </PostSheetHostContext.Provider>
  )
}

export function usePostSheetHost() {
  return useContext(PostSheetHostContext)
}
