import { useCallback, useEffect, useState } from 'react'

import {
  getUnreadCount,
  subscribeUnreadCountChanged,
} from '~/community/lib/notifications'
import { supabase } from '~/lib/supabase/client'
import { useSupabase } from '~/providers/SupabaseProvider'

type CountListener = (count: number) => void

/** Shared across desktop + mobile headers so dual chrome cannot double-subscribe. */
let sharedUserId: string | null = null
let sharedCount = 0
let sharedRefs = 0
let sharedChannel: ReturnType<typeof supabase.channel> | null = null
let sharedInterval: ReturnType<typeof setInterval> | null = null
let sharedLocalUnsub: (() => void) | null = null
const sharedListeners = new Set<CountListener>()

function emitSharedCount(next: number) {
  sharedCount = next
  sharedListeners.forEach((listener) => listener(next))
}

async function refreshSharedCount(userId: string) {
  const value = await getUnreadCount(userId)
  if (sharedUserId === userId) emitSharedCount(value)
}

function stopSharedUnread() {
  if (sharedInterval) {
    clearInterval(sharedInterval)
    sharedInterval = null
  }
  sharedLocalUnsub?.()
  sharedLocalUnsub = null
  if (sharedChannel) {
    void supabase.removeChannel(sharedChannel)
    sharedChannel = null
  }
  sharedUserId = null
  emitSharedCount(0)
}

function startSharedUnread(userId: string) {
  if (sharedUserId === userId && sharedChannel) return
  stopSharedUnread()
  sharedUserId = userId
  void refreshSharedCount(userId)
  sharedInterval = setInterval(() => {
    void refreshSharedCount(userId)
  }, 60_000)
  sharedLocalUnsub = subscribeUnreadCountChanged(() => {
    void refreshSharedCount(userId)
  })
  sharedChannel = supabase
    .channel(`notifications-unread:${userId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'notifications',
        filter: `recipient_id=eq.${userId}`,
      },
      () => {
        void refreshSharedCount(userId)
      },
    )
    .subscribe()
}

/** Live unread notification badge count (poll + realtime for all platforms). */
export function useUnreadNotifications() {
  const { user } = useSupabase()
  const [count, setCount] = useState(sharedCount)

  const refresh = useCallback(async () => {
    if (!user?.id) {
      setCount(0)
      return
    }
    await refreshSharedCount(user.id)
  }, [user?.id])

  useEffect(() => {
    const listener: CountListener = (next) => setCount(next)
    sharedListeners.add(listener)

    if (!user?.id) {
      setCount(0)
      return () => {
        sharedListeners.delete(listener)
      }
    }

    sharedRefs += 1
    startSharedUnread(user.id)
    setCount(sharedCount)

    return () => {
      sharedListeners.delete(listener)
      sharedRefs = Math.max(0, sharedRefs - 1)
      if (sharedRefs === 0) stopSharedUnread()
    }
  }, [user?.id])

  return { count, refresh }
}
