import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Platform } from 'react-native'

import { ensureAppCacheHydrated } from '~/lib/bootstrap/warm-app-cache'
import { peekAppCache, readAppCache, writeAppCache } from '~/lib/cache/app-cache'
import { canPaintFeedCache } from '~/lib/cache/web-hydrate'
import { FEED_FRESH_MS, isFeedFresh, markFeedFresh } from '~/lib/cache/feed-freshness'
import { useAutoRefresh } from '~/lib/cache/useAutoRefresh'
import { toUserFacingError } from '~/lib/errors/user-facing'
import { scheduleIdle } from '~/lib/schedule-idle'
import type { PaginatedResult } from '~/lib/supabase/commerce'
import { useOnReconnect } from '~/providers/ConnectivityProvider'

type PaginatedCacheSnapshot<T> = {
  items: T[]
  page: number
  hasMore: boolean
  pageSize?: number
}

type PrefetchBuffer<T> = {
  page: number
  result: PaginatedResult<T>
}

/** Start next-page prefetch after first paint. Web waits longer so Lighthouse TTI can settle. */
const PREFETCH_IDLE_MS = Platform.OS === 'web' ? 1800 : 400
/** Debounce only enough to collapse FlashList fling storms. */
const LOAD_MORE_DEBOUNCE_MS = 120
/** Keep remounted feeds long enough to restore scroll without huge disk writes. */
const FEED_CACHE_ITEM_CAP = 120
const PREFETCH_TIMEOUT_MS = 12_000
const MAX_EMPTY_APPEND_STREAK = 4

export { markFeedFresh } from '~/lib/cache/feed-freshness'

function mergeUnique<T extends { id: string }>(existing: T[], next: T[]): T[] {
  const seen = new Set(existing.map((item) => item.id))
  const appended = next.filter((item) => !seen.has(item.id))
  return appended.length ? [...existing, ...appended] : existing
}

function paginatedInitialKey<T extends { id: string }>(data?: PaginatedResult<T> | null): string {
  if (!data || data.error || !data.items?.length) return ''
  const first = data.items[0]?.id ?? ''
  const last = data.items[data.items.length - 1]?.id ?? ''
  return `${data.page}:${data.hasMore ? 1 : 0}:${data.items.length}:${first}:${last}`
}

type UsePaginatedFeedOptions<T> = {
  fetchPage: (page: number) => Promise<PaginatedResult<T>>
  enabled?: boolean
  cacheKey?: string
  initialData?: PaginatedResult<T>
  /** Extra invalidation topics that should silently refresh this feed. */
  watchKeys?: string[]
  /** Idle-prefetch the next page after a successful load. Default true. */
  prefetchNext?: boolean
}

export function usePaginatedFeed<T extends { id: string }>({
  fetchPage,
  enabled = true,
  cacheKey,
  initialData,
  watchKeys,
  prefetchNext = true,
}: UsePaginatedFeedOptions<T>) {
  // Parent loaders often hand a new object with the same first page. Key by
  // content so hydrate / filter identity churn cannot restart pagination.
  const initialDataRef = useRef(initialData)
  initialDataRef.current = initialData
  const initialKey = paginatedInitialKey(initialData)
  const initialDataSnapshot = useMemo(() => {
    const data = initialDataRef.current
    if (!data || data.error || !data.items.length) return null
    return {
      items: data.items,
      page: data.page,
      hasMore: data.hasMore,
    }
  }, [initialKey])
  // Web SSR HTML and the first client paint must match. After hydrate, SPA tab
  // switches can paint the last session cache instead of waiting on the network.
  const initialSnapshot =
    initialDataSnapshot ??
    (cacheKey && canPaintFeedCache() ? peekAppCache<PaginatedCacheSnapshot<T>>(cacheKey) : null)
  const [items, setItems] = useState<T[]>(initialSnapshot?.items ?? [])
  const [page, setPage] = useState(initialSnapshot?.page ?? 0)
  const [hasMore, setHasMore] = useState(
    initialSnapshot ? initialSnapshot.hasMore || initialSnapshot.items.length >= 12 : true,
  )
  const [isLoading, setIsLoading] = useState(enabled && !initialSnapshot)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inFlightRef = useRef(false)
  const fetchGenerationRef = useRef(0)
  const hasItemsRef = useRef((initialSnapshot?.items?.length ?? 0) > 0)
  const loadMoreAtRef = useRef(0)
  const pageRef = useRef(initialSnapshot?.page ?? 0)
  const hasMoreRef = useRef(
    initialSnapshot ? initialSnapshot.hasMore || initialSnapshot.items.length >= 12 : true,
  )
  const isLoadingRef = useRef(enabled && !initialSnapshot)
  const isLoadingMoreRef = useRef(false)
  const isRefreshingRef = useRef(false)
  const prefetchBufferRef = useRef<PrefetchBuffer<T> | null>(null)
  const prefetchInFlightPageRef = useRef<number | null>(null)
  const prefetchPromiseRef = useRef<Promise<PrefetchBuffer<T> | null> | null>(null)
  const cancelIdlePrefetchRef = useRef<(() => void) | null>(null)
  const loadMoreTokenRef = useRef(0)
  const emptyAppendStreakRef = useRef(0)
  const loadMoreRef = useRef<() => void>(() => {})
  const fetchPageRef = useRef(fetchPage)
  fetchPageRef.current = fetchPage
  hasItemsRef.current = items.length > 0
  pageRef.current = page
  hasMoreRef.current = hasMore
  isLoadingRef.current = isLoading
  isLoadingMoreRef.current = isLoadingMore
  isRefreshingRef.current = isRefreshing

  const clearPrefetch = useCallback(() => {
    cancelIdlePrefetchRef.current?.()
    cancelIdlePrefetchRef.current = null
    prefetchBufferRef.current = null
    prefetchInFlightPageRef.current = null
    prefetchPromiseRef.current = null
  }, [])

  const persistFeedSnapshot = useCallback(
    async (snapshot: PaginatedCacheSnapshot<T>) => {
      if (!cacheKey) return
      const items = snapshot.items.slice(0, FEED_CACHE_ITEM_CAP)
      const pageSize = snapshot.pageSize && snapshot.pageSize > 0 ? snapshot.pageSize : 12
      const page =
        items.length < snapshot.items.length
          ? Math.max(0, Math.ceil(items.length / pageSize) - 1)
          : snapshot.page
      await writeAppCache(cacheKey, {
        ...snapshot,
        items,
        page,
        pageSize,
      })
    },
    [cacheKey],
  )

  const markFetched = useCallback(() => {
    if (cacheKey) markFeedFresh(cacheKey)
  }, [cacheKey])

  const startPrefetch = useCallback(
    (afterPage: number, generation: number): Promise<PrefetchBuffer<T> | null> => {
      const nextPage = afterPage + 1
      if (prefetchBufferRef.current?.page === nextPage) {
        return Promise.resolve(prefetchBufferRef.current)
      }
      if (prefetchInFlightPageRef.current === nextPage && prefetchPromiseRef.current) {
        return prefetchPromiseRef.current
      }

      prefetchInFlightPageRef.current = nextPage
      const promise = Promise.race([
        fetchPageRef.current(nextPage),
        new Promise<PaginatedResult<T>>((resolve) => {
          setTimeout(
            () =>
              resolve({
                items: [],
                page: nextPage,
                pageSize: 0,
                hasMore: true,
                error: 'prefetch-timeout',
              }),
            PREFETCH_TIMEOUT_MS,
          )
        }),
      ])
        .then((result) => {
          if (generation !== fetchGenerationRef.current) return null
          if (pageRef.current !== afterPage) return null
          if (result.error) return null
          const buffered = { page: nextPage, result }
          prefetchBufferRef.current = buffered
          return buffered
        })
        .catch(() => null)
        .finally(() => {
          if (prefetchInFlightPageRef.current === nextPage) {
            prefetchInFlightPageRef.current = null
          }
          if (prefetchPromiseRef.current === promise) {
            prefetchPromiseRef.current = null
          }
        })

      prefetchPromiseRef.current = promise
      return promise
    },
    [],
  )

  const schedulePrefetch = useCallback(
    (afterPage: number, generation: number) => {
      if (!prefetchNext) return
      cancelIdlePrefetchRef.current?.()
      cancelIdlePrefetchRef.current = null

      const nextPage = afterPage + 1
      if (prefetchBufferRef.current?.page === nextPage) return
      if (prefetchInFlightPageRef.current === nextPage) return

      cancelIdlePrefetchRef.current = scheduleIdle(() => {
        if (generation !== fetchGenerationRef.current) return
        if (!hasMoreRef.current) return
        if (pageRef.current !== afterPage) return
        void startPrefetch(afterPage, generation)
      }, PREFETCH_IDLE_MS)
    },
    [prefetchNext, startPrefetch],
  )

  const applyAppendResult = useCallback(
    (pageToLoad: number, result: PaginatedResult<T>, generation: number) => {
      if (generation !== fetchGenerationRef.current) return

      if (result.error) {
        setError(toUserFacingError(result.error))
        return
      }

      setError(null)
      markFetched()
      setItems((current) => {
        const nextItems = mergeUnique(current, result.items)
        if (cacheKey) {
          void persistFeedSnapshot({
            items: nextItems,
            page: pageToLoad,
            hasMore: result.hasMore,
            pageSize: result.pageSize,
          })
        }
        return nextItems
      })
      setPage(pageToLoad)
      pageRef.current = pageToLoad
      setHasMore(result.hasMore)
      hasMoreRef.current = result.hasMore

      if (result.items.length === 0 && result.hasMore) {
        emptyAppendStreakRef.current += 1
        if (emptyAppendStreakRef.current <= MAX_EMPTY_APPEND_STREAK) {
          queueMicrotask(() => loadMoreRef.current())
        }
      } else {
        emptyAppendStreakRef.current = 0
      }

      if (result.hasMore) {
        schedulePrefetch(pageToLoad, generation)
      }
    },
    [cacheKey, markFetched, persistFeedSnapshot, schedulePrefetch],
  )

  const loadPage = useCallback(
    async (pageToLoad: number, append: boolean, silent = false) => {
      if (!enabled) return
      // Non-append loads always win (tab/filter change); append still respects in-flight.
      if (append && inFlightRef.current) return
      // A silent refresh must not cancel an in-flight load-more (generation bump
      // used to drop the next page and leave "Loading more…" stuck).
      if (!append && silent && inFlightRef.current) return

      const keepGeneration = append || (silent && hasItemsRef.current)
      const generation = keepGeneration ? fetchGenerationRef.current : ++fetchGenerationRef.current
      if (!append && !silent) {
        clearPrefetch()
      }

      if (!(silent && hasItemsRef.current)) {
        inFlightRef.current = true
      }
      if (append) {
        setIsLoadingMore(true)
      } else if (silent && hasItemsRef.current) {
        // Background revalidation: keep current content, no spinners.
      } else if (hasItemsRef.current) {
        setIsRefreshing(true)
      } else {
        setIsLoading(true)
      }

      try {
        const result = await fetchPage(pageToLoad)

        // Stale response after tab/filter change — ignore payload, but always
        // clear this request's loading flags so skeletons cannot stick forever.
        if (generation !== fetchGenerationRef.current) {
          return
        }

        if (result.error) {
          // Preserve cached / already-loaded content instead of wiping the list.
          setError(toUserFacingError(result.error))
          if (!append && !hasItemsRef.current) {
            setHasMore(false)
            hasMoreRef.current = false
          }
        } else {
          setError(null)
          markFetched()
          const silentMerge = !append && silent && hasItemsRef.current
          setItems((current) => {
            // Silent revalidation keeps already-loaded pages below the fresh
            // first page so scroll position and pagination are preserved.
            const nextItems = append
              ? mergeUnique(current, result.items)
              : silentMerge
                ? mergeUnique(result.items, current)
                : result.items
            if (cacheKey) {
              void persistFeedSnapshot({
                items: nextItems,
                page: silentMerge ? pageRef.current : pageToLoad,
                hasMore: silentMerge
                  ? hasMoreRef.current || result.hasMore
                  : result.hasMore,
                pageSize: result.pageSize,
              })
            }
            return nextItems
          })
          if (!silentMerge) {
            setPage(pageToLoad)
            pageRef.current = pageToLoad
            setHasMore(result.hasMore)
            hasMoreRef.current = result.hasMore
            if (result.hasMore) {
              schedulePrefetch(pageToLoad, generation)
            }
          } else {
            // Silent first-page refresh must still publish hasMore. Leaving it
            // stale after SSR/cache paint is what froze infinite scroll.
            if (pageRef.current === 0) {
              setHasMore(result.hasMore)
              hasMoreRef.current = result.hasMore
            } else if (result.hasMore) {
              setHasMore(true)
              hasMoreRef.current = true
            }
            if (result.hasMore && pageRef.current === 0) {
              schedulePrefetch(0, generation)
            }
          }
        }
      } catch (err) {
        if (generation !== fetchGenerationRef.current) return
        setError(toUserFacingError(err, 'Could not load this list. Please try again.'))
        if (!append && !hasItemsRef.current) {
          setHasMore(false)
          hasMoreRef.current = false
        }
      } finally {
        if (generation === fetchGenerationRef.current) {
          setIsLoading(false)
          setIsRefreshing(false)
          if (!(silent && hasItemsRef.current && !append)) {
            setIsLoadingMore(false)
            inFlightRef.current = false
          }
        }
      }
    },
    [
      cacheKey,
      clearPrefetch,
      enabled,
      fetchPage,
      markFetched,
      persistFeedSnapshot,
      schedulePrefetch,
    ],
  )

  useEffect(() => {
    if (!enabled) {
      clearPrefetch()
      // Keep SSR / already-fetched items so delaying a feed does not blank first paint.
      setIsLoading(false)
      setIsRefreshing(false)
      setIsLoadingMore(false)
      return
    }

    let cancelled = false
    // Invalidate any in-flight response from the previous key/fetcher.
    fetchGenerationRef.current += 1
    loadMoreTokenRef.current += 1
    inFlightRef.current = false
    setIsLoadingMore(false)
    clearPrefetch()

    void (async () => {
      let hasCached = false
      if (cacheKey) {
        if (Platform.OS !== 'web') await ensureAppCacheHydrated()
        if (cancelled) return
        const cached =
          initialDataSnapshot ??
          peekAppCache<PaginatedCacheSnapshot<T>>(cacheKey) ??
          (await readAppCache<PaginatedCacheSnapshot<T>>(cacheKey))
        if (cancelled) return
        if (cached?.items?.length) {
          hasCached = true
          const pageSize = cached.pageSize && cached.pageSize > 0 ? cached.pageSize : 12
          const restoredPage = Math.max(
            0,
            Math.min(cached.page, Math.ceil(cached.items.length / pageSize) - 1),
          )
          setItems(cached.items)
          setPage(restoredPage)
          pageRef.current = restoredPage
          // A full first page must keep paging even if an older cache wrote hasMore false.
          const cachedHasMore = cached.hasMore || cached.items.length >= pageSize || restoredPage > 0
          setHasMore(cachedHasMore)
          hasMoreRef.current = cachedHasMore
          setIsLoading(false)
          // SSR loader data is already on screen. Mark it fresh so hydrate does
          // not stampede the same first-page queries Lighthouse just waited on.
          if (initialDataSnapshot?.items?.length) {
            markFeedFresh(cacheKey)
          }
          if (initialDataSnapshot?.items?.length || isFeedFresh(cacheKey, FEED_FRESH_MS)) {
            // Fresh enough — skip another network round-trip on tab revisit.
            if (cached.hasMore) {
              schedulePrefetch(restoredPage, fetchGenerationRef.current)
            }
            return
          }
        } else {
          // Drop previous tab/filter results so we never flash the wrong media type.
          setItems([])
          setPage(0)
          pageRef.current = 0
          setHasMore(true)
          hasMoreRef.current = true
          setIsLoading(true)
        }
      } else if (initialDataSnapshot?.items?.length) {
        hasCached = true
        setItems(initialDataSnapshot.items)
        setPage(initialDataSnapshot.page)
        pageRef.current = initialDataSnapshot.page
        setHasMore(initialDataSnapshot.hasMore)
        hasMoreRef.current = initialDataSnapshot.hasMore
        setIsLoading(false)
        if (initialDataSnapshot.hasMore) {
          schedulePrefetch(initialDataSnapshot.page, fetchGenerationRef.current)
        }
        return
      } else {
        setItems([])
        setPage(0)
        pageRef.current = 0
        setHasMore(true)
        hasMoreRef.current = true
        setIsLoading(true)
      }

      if (!cancelled) {
        // Cached tabs: silent background refresh so UI stays instant.
        await loadPage(0, false, hasCached)
      }
    })()

    return () => {
      cancelled = true
      loadMoreTokenRef.current += 1
      inFlightRef.current = false
      setIsLoadingMore(false)
      cancelIdlePrefetchRef.current?.()
      cancelIdlePrefetchRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload when key/enabled/fetcher/initial data changes
  }, [cacheKey, enabled, fetchPage, initialDataSnapshot])

  // Silently revalidate when related data is mutated elsewhere in the app.
  // Pending invalidations flush when the screen is focused again (see useAutoRefresh).
  const silentRefresh = useCallback(() => {
    if (!enabled || inFlightRef.current) return
    void loadPage(0, false, true)
  }, [enabled, loadPage])

  useAutoRefresh([cacheKey, ...(watchKeys ?? [])], silentRefresh)

  const loadMore = useCallback(() => {
    // Keep paging while a background refresh is in flight — blocking loadMore
    // on isRefreshing is what froze community infinite scroll at "Loading more…".
    if (!enabled || !hasMoreRef.current || isLoadingMoreRef.current) {
      return
    }
    if ((isLoadingRef.current || isRefreshingRef.current) && !hasItemsRef.current) {
      return
    }
    const now = Date.now()
    // Debounce rapid onEndReached storms from FlashList during fling.
    if (now - loadMoreAtRef.current < LOAD_MORE_DEBOUNCE_MS) return
    loadMoreAtRef.current = now
    if (inFlightRef.current) return

    const nextPage = pageRef.current + 1
    const afterPage = pageRef.current
    const generation = fetchGenerationRef.current
    const token = ++loadMoreTokenRef.current
    const buffered = prefetchBufferRef.current
    if (buffered?.page === nextPage && !buffered.result.error) {
      prefetchBufferRef.current = null
      applyAppendResult(nextPage, buffered.result, generation)
      return
    }

    // Cancel delayed idle prefetch and share one in-flight request for this page.
    cancelIdlePrefetchRef.current?.()
    cancelIdlePrefetchRef.current = null

    inFlightRef.current = true
    setIsLoadingMore(true)

    const work = prefetchNext
      ? startPrefetch(afterPage, generation).then((ready) => {
          if (token !== loadMoreTokenRef.current) return
          if (ready?.page === nextPage && !ready.result.error) {
            prefetchBufferRef.current = null
            applyAppendResult(nextPage, ready.result, generation)
            return
          }
          return fetchPageRef.current(nextPage).then((result) => {
            if (token !== loadMoreTokenRef.current) return
            applyAppendResult(nextPage, result, generation)
          })
        })
      : fetchPageRef.current(nextPage).then((result) => {
          if (token !== loadMoreTokenRef.current) return
          applyAppendResult(nextPage, result, generation)
        })

    void work
      .catch((err) => {
        if (token !== loadMoreTokenRef.current) return
        setError(toUserFacingError(err, 'Could not load more. Please try again.'))
      })
      .finally(() => {
        if (token !== loadMoreTokenRef.current) return
        setIsLoadingMore(false)
        inFlightRef.current = false
      })
  }, [applyAppendResult, enabled, prefetchNext, startPrefetch])

  loadMoreRef.current = loadMore

  const refresh = useCallback(() => {
    if (!enabled) return
    void loadPage(0, false)
  }, [enabled, loadPage])

  useOnReconnect(() => {
    if (!enabled || inFlightRef.current) return
    void loadPage(0, false, true)
  })

  const removeItem = useCallback((id: string) => {
    setItems((current) => current.filter((item) => item.id !== id))
  }, [])

  const patchItem = useCallback((id: string, patch: Partial<T>) => {
    setItems((current) =>
      current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    )
  }, [])

  const showingCached = items.length > 0 && !!error

  return {
    items,
    isLoading,
    isRefreshing,
    isLoadingMore,
    hasMore,
    error,
    showingCached,
    loadMore,
    refresh,
    removeItem,
    patchItem,
  }
}
