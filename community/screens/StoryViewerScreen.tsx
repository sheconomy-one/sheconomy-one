import { useParams } from 'one'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Alert, AppState, Platform, Pressable } from 'react-native'

import {
  deleteStory,
  fetchStoryRings,
  fetchStoryViewers,
  fetchUserStories,
  markStoryViewed,
  replyToStory,
  type StoryRing,
  type StorySlide,
  type StoryViewer,
} from '~/community/lib/stories'
import { useCommunityUi } from '~/community/lib/community-theme'
import { AppBottomSheet } from '~/components/ui/BottomSheet'
import { Input } from '~/components/ui/Input'
import { useAppToast } from '~/components/ui/useAppToast'
import {
  Avatar,
  Icons,
  Image,
  Spinner,
  Text,
  XStack,
  YStack,
} from '~/components/ui/chrome'
import { useAppBackNavigation } from '~/hooks/useAppBackNavigation'
import { useAppLayout } from '~/hooks/useAppLayout'
import { useKeyboardVisible } from '~/hooks/useKeyboardVisible'
import { hasOpenOverlay } from '~/hooks/useOverlayDismiss'
import { NativeVideoFile } from '~/lib/native/NativeMediaPlayers'
import { navigateApp } from '~/lib/platform/navigate'
import { chatRoutes, communityRoutes } from '~/lib/routes'
import { useSupabase } from '~/providers/SupabaseProvider'

import { toTitleCase } from '~/lib/text-case'
const TEXT_IMAGE_SLIDE_MS = 5000
const VIDEO_MAX_SLIDE_MS = 30000
const HOLD_MS = 180

function formatViewedAt(value: string | null): string {
  if (!value) return ''
  try {
    return new Date(value).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    })
  } catch {
    return ''
  }
}

export function StoryViewerScreen() {
  const communityUi = useCommunityUi()
  const { userId: routeUserId } = useParams<{ userId: string }>()
  const { goBack } = useAppBackNavigation()
  const { isDesktop, mobileTabBarOffset } = useAppLayout()
  const keyboardVisible = useKeyboardVisible()
  const toast = useAppToast()
  const { user } = useSupabase()
  const viewerId = user?.id
  // Authors advance inside this screen so Back still returns to where it opened.
  const [author, setAuthor] = useState({ route: routeUserId, id: routeUserId })
  const userId = author.route === routeUserId ? author.id : routeUserId
  const queueRef = useRef<{ route: string | undefined; ids: string[] } | null>(null)
  const exitingRef = useRef(false)
  const dockOffset =
    Platform.OS === 'web' && !isDesktop && !keyboardVisible ? mobileTabBarOffset : 0

  const [slides, setSlides] = useState<StorySlide[]>([])
  const [rings, setRings] = useState<StoryRing[]>([])
  const [index, setIndex] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [paused, setPaused] = useState(false)
  const [progress, setProgress] = useState(0)
  const [videoDurationMs, setVideoDurationMs] = useState<number | null>(null)
  const [replyText, setReplyText] = useState('')
  const [isSendingReply, setIsSendingReply] = useState(false)
  const [viewersOpen, setViewersOpen] = useState(false)
  const [viewers, setViewers] = useState<StoryViewer[]>([])
  const [viewersLoading, setViewersLoading] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)

  const holdingRef = useRef(false)
  const rafRef = useRef<number | null>(null)
  const startedAtRef = useRef(0)
  const elapsedRef = useRef(0)
  const advancingRef = useRef(false)
  const webVideoRef = useRef<HTMLVideoElement | null>(null)
  const viewedIdsRef = useRef<Set<string>>(new Set())
  const pausedRef = useRef(false)
  const videoDurationMsRef = useRef<number | null>(null)
  const slideMediaTypeRef = useRef<string | null>(null)
  const replyFocusedRef = useRef(false)

  const isOwnStory = Boolean(viewerId && userId && viewerId === userId)
  const slide = slides[index]
  pausedRef.current = paused
  videoDurationMsRef.current = videoDurationMs
  slideMediaTypeRef.current = slide?.media_type ?? null

  const authorQueue = useMemo(() => {
    if (!routeUserId) return []
    if (queueRef.current?.route === routeUserId && queueRef.current.ids.length > 1) {
      return queueRef.current.ids
    }
    const start = rings.findIndex((r) => r.user_id === routeUserId)
    if (start < 0) return [routeUserId]
    const ids = [...rings.slice(start), ...rings.slice(0, start)]
      .map((r) => r.user_id)
      .filter((id, i) => i === 0 || id !== viewerId)
    queueRef.current = { route: routeUserId, ids }
    return ids
  }, [rings, routeUserId, viewerId])

  const close = useCallback(() => {
    if (exitingRef.current) return
    exitingRef.current = true
    goBack()
  }, [goBack])

  const loadSeqRef = useRef(0)
  const load = useCallback(async () => {
    const seq = ++loadSeqRef.current
    if (!userId) {
      setSlides([])
      setIsLoading(false)
      return
    }
    setIsLoading(true)
    try {
      const [data, ringData] = await Promise.all([
        fetchUserStories(userId),
        viewerId ? fetchStoryRings(viewerId) : Promise.resolve([] as StoryRing[]),
      ])
      if (seq !== loadSeqRef.current) return
      setRings(ringData)
      setSlides(data)
      const firstUnseen = data.findIndex((s) => !s.user_viewed)
      setIndex(firstUnseen >= 0 ? firstUnseen : 0)
      setProgress(0)
      setVideoDurationMs(null)
      setReplyText('')
      setPaused(false)
      setViewersOpen(false)
    } catch {
      if (seq === loadSeqRef.current) setSlides([])
    } finally {
      if (seq === loadSeqRef.current) setIsLoading(false)
    }
  }, [viewerId, userId])

  useEffect(() => {
    exitingRef.current = false
    void load()
  }, [load])

  useEffect(() => {
    const current = slides[index]
    if (!current || !viewerId || isLoading) return
    if (viewedIdsRef.current.has(current.id)) return
    viewedIdsRef.current.add(current.id)
    void Promise.resolve(markStoryViewed(current.id, viewerId)).catch(() => {})
  }, [index, isLoading, slides, viewerId])

  const goToNextAuthorOrExit = useCallback(() => {
    const pos = userId ? authorQueue.indexOf(userId) : -1
    const nextAuthor = pos >= 0 ? authorQueue[pos + 1] : undefined
    if (nextAuthor && nextAuthor !== userId) {
      setIsLoading(true)
      setAuthor({ route: routeUserId, id: nextAuthor })
      return
    }
    close()
  }, [authorQueue, close, routeUserId, userId])

  const goNext = useCallback(() => {
    if (advancingRef.current) return
    advancingRef.current = true
    if (index < slides.length - 1) {
      setIndex((i) => i + 1)
      setProgress(0)
      setVideoDurationMs(null)
      elapsedRef.current = 0
      // Allow the next slide's timer to advance again on the following frame.
      requestAnimationFrame(() => {
        advancingRef.current = false
      })
      return
    }
    goToNextAuthorOrExit()
  }, [goToNextAuthorOrExit, index, slides.length])

  const goPrev = useCallback(() => {
    advancingRef.current = false
    if (index > 0) {
      setIndex((i) => i - 1)
      setProgress(0)
      setVideoDurationMs(null)
      elapsedRef.current = 0
      return
    }
    close()
  }, [close, index])

  // Animated timed progress + auto-advance (paused while holding / sheet open).
  // For video, duration may arrive after mount — refs keep the running loop current.
  useEffect(() => {
    if (!slide || viewersOpen || isLoading) return
    advancingRef.current = false
    elapsedRef.current = 0
    setProgress(0)
    startedAtRef.current = performance.now()

    const tick = (now: number) => {
      if (pausedRef.current || holdingRef.current) {
        startedAtRef.current = now
        rafRef.current = requestAnimationFrame(tick)
        return
      }
      const delta = now - startedAtRef.current
      startedAtRef.current = now
      elapsedRef.current += delta
      const knownVideoMs = videoDurationMsRef.current
      const duration =
        slideMediaTypeRef.current === 'video'
          ? Math.min(knownVideoMs && knownVideoMs > 0 ? knownVideoMs : VIDEO_MAX_SLIDE_MS, VIDEO_MAX_SLIDE_MS)
          : TEXT_IMAGE_SLIDE_MS
      const next = Math.min(1, elapsedRef.current / duration)
      setProgress(next)
      if (next >= 1) {
        goNext()
        return
      }
      rafRef.current = requestAnimationFrame(tick)
    }

    rafRef.current = requestAnimationFrame(tick)

    return () => {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }, [goNext, isLoading, slide?.id, viewersOpen])

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') setPaused(true)
      else if (state === 'active' && !holdingRef.current && !replyFocusedRef.current) setPaused(false)
    })
    return () => {
      sub.remove()
    }
  }, [])

  useEffect(() => {
    if (Platform.OS !== 'web' || isLoading || !slide) return
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || hasOpenOverlay() || replyFocusedRef.current) return
      if (event.key === 'ArrowRight') goNext()
      else if (event.key === 'ArrowLeft') goPrev()
      else if (event.key === 'Escape') close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [close, goNext, goPrev, isLoading, slide])

  // Pause / resume web video with hold state.
  useEffect(() => {
    const el = webVideoRef.current
    if (!el) return
    if (paused || viewersOpen) {
      el.pause()
    } else {
      void el.play().catch(() => {
        // Browsers block unmuted autoplay; keep the story moving without sound.
        el.muted = true
        void el.play().catch(() => {})
      })
    }
  }, [paused, viewersOpen, slide?.id])

  const startHold = () => {
    holdingRef.current = true
    setPaused(true)
  }

  const endHold = () => {
    if (!holdingRef.current) return
    holdingRef.current = false
    if (!replyFocusedRef.current) setPaused(false)
  }

  const openViewers = async () => {
    if (!slide || !isOwnStory) return
    setViewers([])
    setViewersOpen(true)
    setPaused(true)
    setViewersLoading(true)
    try {
      const { items, error } = await fetchStoryViewers(slide.id)
      if (error) {
        toast.show('Could not load viewers', { tone: 'danger', message: error })
        return
      }
      setViewers(items)
    } catch {
      toast.show('Could not load viewers', { tone: 'danger' })
    } finally {
      setViewersLoading(false)
    }
  }

  const handleDelete = async () => {
    if (!slide || !user || !isOwnStory || isDeleting) return
    setIsDeleting(true)
    const { error } = await deleteStory(slide.id, user.id)
      .catch(() => ({ error: 'Please try again.' }))
      .finally(() => setIsDeleting(false))
    if (error) {
      toast.show('Could not delete story', { tone: 'danger', message: error })
      setPaused(false)
      return
    }
    toast.show('Story deleted', { tone: 'success' })
    const remaining = slides.filter((s) => s.id !== slide.id)
    if (!remaining.length) {
      close()
      return
    }
    setPaused(false)
    setSlides(remaining)
    setIndex((i) => Math.min(i, remaining.length - 1))
    setProgress(0)
    setVideoDurationMs(null)
  }

  const confirmDelete = () => {
    if (!slide || !isOwnStory || isDeleting) return
    setPaused(true)
    const cancel = () => setPaused(false)
    if (Platform.OS === 'web') {
      if (window.confirm('Delete this story? This cannot be undone.')) void handleDelete()
      else cancel()
      return
    }
    Alert.alert(
      'Delete story?',
      'This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel', onPress: cancel },
        { text: 'Delete', style: 'destructive', onPress: () => void handleDelete() },
      ],
      { cancelable: true, onDismiss: cancel },
    )
  }

  const handleReply = async () => {
    if (!slide || !user || isOwnStory || isSendingReply) return
    const text = replyText.trim()
    if (!text) return
    setIsSendingReply(true)
    const { conversationId, error } = await replyToStory({
      authorId: slide.user_id,
      senderId: user.id,
      storyId: slide.id,
      text,
      previewUrl: slide.media_url,
      previewText: slide.content,
    })
      .catch(() => ({ conversationId: null, error: 'Please try again.' }))
      .finally(() => setIsSendingReply(false))
    if (error) {
      toast.show('Could not send reply', { tone: 'danger', message: error })
      return
    }
    setReplyText('')
    toast.show('Reply sent', { tone: 'success' })
    if (conversationId) {
      exitingRef.current = true
      navigateApp(chatRoutes.conversation(conversationId))
    }
  }

  if (isLoading) {
    return (
      <YStack flex={1} alignItems="center" justifyContent="center" backgroundColor="#000">
        <Spinner size="large" color="white" />
      </YStack>
    )
  }

  if (!slides.length || !slide) {
    return (
      <YStack
        flex={1}
        alignItems="center"
        justifyContent="center"
        backgroundColor="#000"
        padding={24}
        gap={16}
        marginBottom={dockOffset}
      >
        <Text color="white">No active stories.</Text>
        <XStack
          paddingHorizontal={18}
          paddingVertical={10}
          borderRadius={999}
          backgroundColor={communityUi.brand}
          cursor="pointer"
          onPress={close}
          accessibilityRole="button"
        >
          <Text color="white" fontWeight="600">
            Go back
          </Text>
        </XStack>
      </YStack>
    )
  }

  return (
    <YStack
      flex={1}
      minHeight={0}
      marginBottom={dockOffset}
      backgroundColor="#000"
      position="relative"
      overflow="hidden"
    >
      <XStack position="absolute" top={16} left={16} right={16} gap={4} zIndex={4}>
        {slides.map((s, i) => (
          <YStack
            key={s.id}
            flex={1}
            height={3}
            borderRadius={2}
            backgroundColor="rgba(255,255,255,0.3)"
            overflow="hidden"
          >
            <YStack
              height="100%"
              width={i < index ? '100%' : i === index ? `${Math.round(progress * 100)}%` : '0%'}
              backgroundColor="white"
            />
          </YStack>
        ))}
      </XStack>

      <XStack
        position="absolute"
        top={30}
        left={16}
        right={16}
        zIndex={5}
        alignItems="center"
        justifyContent="space-between"
        pointerEvents="box-none"
      >
        <XStack
          alignItems="center"
          gap={8}
          cursor="pointer"
          onPress={close}
          width={36}
          height={36}
          borderRadius={999}
          backgroundColor="rgba(0,0,0,0.45)"
          justifyContent="center"
          accessibilityRole="button"
          accessibilityLabel="Close story"
        >
          <Icons.X size={22} color="white" />
        </XStack>

        {isOwnStory ? (
          <XStack gap={12} alignItems="center">
            <XStack
              alignItems="center"
              gap={6}
              paddingHorizontal={10}
              paddingVertical={6}
              borderRadius={999}
              backgroundColor="rgba(0,0,0,0.45)"
              cursor="pointer"
              onPress={() => void openViewers()}
              accessibilityLabel="Seen by"
            >
              <Icons.Eye size={16} color="white" />
              <Text color="white" fontSize={13} fontWeight="600">
                {slide.view_count ?? 0}
              </Text>
            </XStack>
            <XStack
              width={36}
              height={36}
              borderRadius={999}
              alignItems="center"
              justifyContent="center"
              backgroundColor="rgba(0,0,0,0.45)"
              cursor="pointer"
              opacity={isDeleting ? 0.5 : 1}
              onPress={confirmDelete}
              accessibilityLabel="Delete story"
            >
              {isDeleting ? <Spinner size="small" color="white" /> : <Icons.Trash2 size={16} color="white" />}
            </XStack>
          </XStack>
        ) : null}
      </XStack>

      {/* Tap / hold zones — leave bottom strip free for reply bar */}
      <Pressable
        style={{ position: 'absolute', top: 0, left: 0, bottom: isOwnStory ? 0 : 72, width: '50%', zIndex: 3 }}
        accessibilityLabel="Previous story"
        delayLongPress={HOLD_MS}
        onLongPress={startHold}
        onPressOut={endHold}
        onPress={goPrev}
      />
      <Pressable
        style={{ position: 'absolute', top: 0, right: 0, bottom: isOwnStory ? 0 : 72, width: '50%', zIndex: 3 }}
        accessibilityLabel="Next story"
        delayLongPress={HOLD_MS}
        onLongPress={startHold}
        onPressOut={endHold}
        onPress={goNext}
      />

      <YStack
        flex={1}
        minHeight={0}
        alignItems="center"
        justifyContent="center"
        paddingHorizontal={16}
        paddingTop={76}
        gap={16}
        paddingBottom={isOwnStory ? 24 : 72}
      >
        {slide.media_type === 'image' && slide.media_url ? (
          <YStack flex={1} minHeight={0} width="100%" maxWidth={720} position="relative">
            <Image
              src={slide.media_url}
              width="100%"
              height="100%"
              objectFit="contain"
              displayWidth={720}
              loading="eager"
              fetchPriority="high"
              alt="Story"
            />
          </YStack>
        ) : slide.media_type === 'video' && slide.media_url ? (
          Platform.OS === 'web' ? (
            <video
              key={slide.id}
              ref={(el) => {
                webVideoRef.current = el
              }}
              src={slide.media_url}
              autoPlay
              playsInline
              muted={false}
              controls={false}
              style={{ maxWidth: '100%', maxHeight: '100%', minHeight: 0, flex: 1, objectFit: 'contain', background: '#000' }}
              onLoadedMetadata={(e) => {
                const d = (e.currentTarget as HTMLVideoElement).duration
                if (Number.isFinite(d) && d > 0) setVideoDurationMs(Math.round(d * 1000))
              }}
              onEnded={goNext}
            />
          ) : (
            <YStack flex={1} minHeight={0} width="100%" maxWidth={720}>
              <NativeVideoFile
                fill
                key={slide.id}
                uri={slide.media_url}
                autoPlay
                nativeControls={false}
                paused={paused || viewersOpen}
                onDurationMs={setVideoDurationMs}
                onEnded={goNext}
              />
            </YStack>
          )
        ) : (
          <YStack
            width="100%"
            maxWidth={420}
            minHeight={320}
            borderRadius={16}
            backgroundColor={slide.background_color ?? communityUi.brand}
            alignItems="center"
            justifyContent="center"
            padding={32}
          >
            <Text fontSize={24} fontWeight="600" color={slide.text_color ?? 'white'} textAlign="center">
              {slide.content}
            </Text>
          </YStack>
        )}

        {slide.content && slide.media_type !== 'text' && slide.media_url ? (
          <Text fontSize={15} color="white" textAlign="center" maxWidth={420}>
            {slide.content}
          </Text>
        ) : null}
      </YStack>

      {!isOwnStory ? (
        <XStack
          position="absolute"
          left={12}
          right={12}
          bottom={12}
          zIndex={6}
          gap={8}
          alignItems="center"
        >
          <Input
            flex={1}
            value={replyText}
            onChangeText={setReplyText}
            placeholder="Reply to story…"
            placeholderTextColor="rgba(255,255,255,0.55)"
            color="white"
            backgroundColor="rgba(255,255,255,0.12)"
            borderColor="rgba(255,255,255,0.25)"
            borderRadius={999}
            height={44}
            paddingHorizontal={16}
            returnKeyType="send"
            onSubmitEditing={() => void handleReply()}
            onFocus={() => {
              replyFocusedRef.current = true
              setPaused(true)
            }}
            onBlur={() => {
              replyFocusedRef.current = false
              if (!viewersOpen) setPaused(false)
            }}
          />
          <XStack
            width={44}
            height={44}
            borderRadius={999}
            alignItems="center"
            justifyContent="center"
            backgroundColor={communityUi.brand}
            cursor="pointer"
            opacity={isSendingReply || !replyText.trim() ? 0.5 : 1}
            onPress={() => void handleReply()}
            accessibilityLabel="Send reply"
          >
            {isSendingReply ? <Spinner size="small" color="white" /> : <Icons.Send size={18} color="white" />}
          </XStack>
        </XStack>
      ) : null}

      <AppBottomSheet
        open={viewersOpen}
        onOpenChange={(open) => {
          setViewersOpen(open)
          if (!open) setPaused(false)
        }}
        title="Seen by"
        fitContent
      >
        {viewersLoading ? (
          <YStack alignItems="center" padding={24}>
            <Spinner size="small" color={communityUi.brand} />
          </YStack>
        ) : viewers.length === 0 ? (
          <Text color={communityUi.textMuted} textAlign="center" paddingVertical={24}>
            No views yet
          </Text>
        ) : (
          viewers.map((viewer) => (
            <XStack key={viewer.viewer_id} alignItems="center" gap={12}>
              <Avatar name={viewer.full_name} src={viewer.avatar_url ?? undefined} size="$3" />
              <YStack flex={1} gap={2}>
                <Text fontWeight="600" color={communityUi.text}>
                  {toTitleCase(viewer.full_name)}
                </Text>
                <Text fontSize={12} color={communityUi.textMuted}>
                  {formatViewedAt(viewer.viewed_at)}
                </Text>
              </YStack>
            </XStack>
          ))
        )}
      </AppBottomSheet>
    </YStack>
  )
}
