import AsyncStorage from '@react-native-async-storage/async-storage'
import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import {
  addWishlistItem,
  fetchWishlistListingIds,
  removeWishlistItem,
  syncLocalFavoritesToWishlist,
} from '~/commerce/lib/wishlist'
import { INVALIDATION_TOPICS, invalidateCache } from '~/lib/cache/invalidation'
import { useAutoRefresh } from '~/lib/cache/useAutoRefresh'
import { createSharedContext } from '~/lib/react/shared-context'
import { useSupabase } from '~/providers/SupabaseProvider'

const LOCAL_FAVORITES_KEY = 'sheconomy:favorites'

type FavoritesContextValue = {
  favoriteIds: string[]
  isLoading: boolean
  error: string | null
  isFavorite: (listingId: string) => boolean
  toggleFavorite: (listingId: string) => Promise<void>
}

const FavoritesContext = createSharedContext<FavoritesContextValue | null>(
  '__sheconomyFavoritesContext',
  null,
)

async function readLocalFavoriteIds(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(LOCAL_FAVORITES_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : []
  } catch {
    return []
  }
}

async function writeLocalFavoriteIds(ids: string[]) {
  await AsyncStorage.setItem(LOCAL_FAVORITES_KEY, JSON.stringify(ids))
}

export function FavoritesProvider({ children }: { children: ReactNode }) {
  const { user, isLoading: authLoading } = useSupabase()
  const [favoriteIds, setFavoriteIds] = useState<string[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const syncedRef = useRef(false)
  const loadedForUserRef = useRef<string | null>(null)
  const userId = user?.id ?? null

  const loadFavorites = useCallback(async () => {
    if (authLoading) return

    // Keep hearts on screen during a background reload for the same member.
    if (loadedForUserRef.current !== userId) setIsLoading(true)
    setError(null)

    try {
      if (userId) {
        const localIds = await readLocalFavoriteIds()
        if (localIds.length && !syncedRef.current) {
          await syncLocalFavoritesToWishlist(userId, localIds)
          await writeLocalFavoriteIds([])
          syncedRef.current = true
        }

        const { listingIds, error: fetchError } = await fetchWishlistListingIds(userId)
        if (!fetchError) {
          setFavoriteIds(listingIds)
        } else {
          setError(fetchError)
        }
      } else {
        const localIds = await readLocalFavoriteIds()
        setFavoriteIds(localIds)
      }
      loadedForUserRef.current = userId
    } catch {
      setError('Could not load your favorites.')
    } finally {
      setIsLoading(false)
    }
  }, [authLoading, userId])

  useEffect(() => {
    void loadFavorites()
  }, [loadFavorites])

  useAutoRefresh([INVALIDATION_TOPICS.commerceWishlist], () => {
    void loadFavorites()
  })

  const isFavorite = useCallback(
    (listingId: string) => favoriteIds.includes(listingId),
    [favoriteIds],
  )

  const toggleFavorite = useCallback(
    async (listingId: string) => {
      const isSaved = favoriteIds.includes(listingId)

      if (userId) {
        if (isSaved) {
          const { error } = await removeWishlistItem(userId, listingId)
          if (error) return
          setFavoriteIds((current) => current.filter((id) => id !== listingId))
        } else {
          const { error } = await addWishlistItem(userId, listingId)
          if (error) return
          setFavoriteIds((current) => [listingId, ...current.filter((id) => id !== listingId)])
        }
        invalidateCache(INVALIDATION_TOPICS.commerceWishlist)
        return
      }

      setFavoriteIds((current) => {
        const next = isSaved
          ? current.filter((id) => id !== listingId)
          : [listingId, ...current.filter((id) => id !== listingId)]
        void writeLocalFavoriteIds(next)
        return next
      })
    },
    [favoriteIds, userId],
  )

  const value = useMemo(
    () => ({ favoriteIds, isLoading, error, isFavorite, toggleFavorite }),
    [favoriteIds, isLoading, error, isFavorite, toggleFavorite],
  )

  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>
}

const FAVORITES_FALLBACK: FavoritesContextValue = {
  favoriteIds: [],
  isLoading: false,
  error: null,
  isFavorite: () => false,
  toggleFavorite: async () => undefined,
}

export function useFavorites() {
  return useContext(FavoritesContext) ?? FAVORITES_FALLBACK
}