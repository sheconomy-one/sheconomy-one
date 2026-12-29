import { useCallback, useEffect, useRef, useState } from 'react'

import { fetchStoryRings, type StoryRing } from '~/community/lib/stories'
import { subscribeStoryRefresh } from '~/community/lib/story-refresh'
import { peekScreenMemory, writeScreenMemory } from '~/lib/cache/screen-memory'
import { supabase } from '~/lib/supabase/client'
import { useSupabase } from '~/providers/SupabaseProvider'

export function useStoryRings() {
  const { user } = useSupabase()
  const userId = user?.id ?? null
  const storiesMemoryKey = userId ? `screen:stories:${userId}` : null
  const cachedRings = storiesMemoryKey ? peekScreenMemory<StoryRing[]>(storiesMemoryKey) : null
  const [rings, setRings] = useState<StoryRing[]>(cachedRings ?? [])
  const [isLoading, setIsLoading] = useState(!cachedRings)
  const ringsRef = useRef(rings)
  ringsRef.current = rings

  const load = useCallback(async () => {
    if (!userId) {
      setRings([])
      setIsLoading(false)
      return
    }
    if (ringsRef.current.length === 0) setIsLoading(true)
    try {
      const data = await fetchStoryRings(userId)
      setRings(data)
      if (storiesMemoryKey) writeScreenMemory(storiesMemoryKey, data)
    } catch {
      setRings([])
    } finally {
      setIsLoading(false)
    }
  }, [storiesMemoryKey, userId])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(
    () =>
      subscribeStoryRefresh(() => {
        void load()
      }),
    [load],
  )

  // Realtime: refresh rings when anyone in the network posts / soft-deletes / expires.
  useEffect(() => {
    if (!user) return

    const channel = supabase
      .channel(`story-rings:${user.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'stories' },
        () => {
          void load()
        },
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [load, userId])

  return { rings, isLoading, refresh: load }
}
