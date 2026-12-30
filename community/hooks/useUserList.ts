import { useCallback, useEffect, useRef, useState } from 'react'

import {
  fetchUserListByKind,
  USER_LIST_PAGE_SIZE,
  type UserListKind,
  type UserListMember,
} from '~/community/lib/user-lists'
import { peekScreenMemory, writeScreenMemory } from '~/lib/cache/screen-memory'
import { INVALIDATION_TOPICS } from '~/lib/cache/invalidation'
import { useAutoRefresh } from '~/lib/cache/useAutoRefresh'

type UserListSnapshot = {
  items: UserListMember[]
  totalCount: number
  page: number
  hasMore: boolean
}

export function useUserList(kind: UserListKind, userId?: string, enabled = true) {
  const memoryKey = enabled && userId ? `screen:user-list:${kind}:${userId}` : null
  const cached = memoryKey ? peekScreenMemory<UserListSnapshot>(memoryKey) : null
  const [items, setItems] = useState<UserListMember[]>(cached?.items ?? [])
  const [totalCount, setTotalCount] = useState(cached?.totalCount ?? 0)
  const [page, setPage] = useState(cached?.page ?? 0)
  const [hasMore, setHasMore] = useState(cached?.hasMore ?? false)
  const [isLoading, setIsLoading] = useState(!cached)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const requestIdRef = useRef(0)
  const hasItemsRef = useRef((cached?.items.length ?? 0) > 0)
  hasItemsRef.current = items.length > 0

  const paginated =
    kind === 'followers' ||
    kind === 'following' ||
    kind === 'connections' ||
    kind === 'suggestions' ||
    kind === 'discover' ||
    kind === 'pending-received' ||
    kind === 'pending-sent'

  const loadPage = useCallback(
    async (pageToLoad: number, append: boolean) => {
      if (!enabled || !userId) {
        setItems([])
        setTotalCount(0)
        setIsLoading(false)
        return
      }

      const requestId = ++requestIdRef.current
      if (append) setIsLoadingMore(true)
      else if (!hasItemsRef.current) setIsLoading(true)

      try {
        const result = await fetchUserListByKind(kind, userId, pageToLoad)
        if (requestId !== requestIdRef.current) return

        if (result.error) {
          setError(result.error)
          if (!append) {
            setItems([])
            setTotalCount(0)
          }
          setHasMore(false)
        } else {
          setError(null)
          setItems((current) => {
            const next = append ? [...current, ...result.items] : result.items
            // Always unique by user id so list length never exceeds real people.
            const byId = new Map(next.map((item) => [item.user_id, item]))
            const unique = Array.from(byId.values())
            if (memoryKey && !append) {
              writeScreenMemory(memoryKey, {
                items: unique,
                totalCount: result.totalCount,
                page: pageToLoad,
                hasMore: paginated ? result.hasMore : false,
              })
            }
            return unique
          })
          setTotalCount(result.totalCount)
          setPage(pageToLoad)
          setHasMore(paginated ? result.hasMore : false)
        }
      } catch {
        if (requestId !== requestIdRef.current) return
        setError('Could not load people')
        if (!append) {
          setItems([])
          setTotalCount(0)
        }
        setHasMore(false)
      } finally {
        if (requestId === requestIdRef.current) {
          setIsLoading(false)
          setIsLoadingMore(false)
        }
      }
    },
    [enabled, kind, memoryKey, paginated, userId],
  )

  useEffect(() => {
    void loadPage(0, false)
  }, [kind, userId, loadPage])

  const loadMore = useCallback(() => {
    if (!paginated || !hasMore || isLoading || isLoadingMore) return
    void loadPage(page + 1, true)
  }, [hasMore, isLoading, isLoadingMore, loadPage, page, paginated])

  const refresh = useCallback(() => {
    void loadPage(0, false)
  }, [loadPage])

  useAutoRefresh(enabled && userId ? [INVALIDATION_TOPICS.communityNetwork] : null, () => {
    void loadPage(0, false)
  })

  return {
    items,
    totalCount,
    isLoading,
    isLoadingMore,
    hasMore,
    error,
    loadMore,
    refresh,
    pageSize: USER_LIST_PAGE_SIZE,
  }
}
