import { useEffect, useState } from 'react'

import {
  buildPostDraftPrompt,
  composeExpansionChips,
  filterPostSuggestionChips,
  isComposeInstruction,
  isGenericFallbackDraft,
  isLeakedComposePrompt,
  isThinOrEchoPostDraft,
  localPhotoPostSuggestions,
  localPostComposeSuggestions,
  type ComposeModeHint,
} from '~/community/lib/post-compose-suggestions'
import { dataUrlToPostPhoto, postPhotosToDataUrls } from '~/community/lib/post-image'
import { mergeMemberHashtags } from '~/community/lib/post-draft-complete'
import { useCommunityUi } from '~/community/lib/community-theme'
import { fetchPublicProfile } from '~/community/lib/network'
import { SherpaMark } from '~/components/ai/SherpaMark'
import { HorizontalScrollRow } from '~/components/layout/HorizontalScrollRow'
import { useAppToast } from '~/components/ui/useAppToast'
import {
  Icons,
  Spinner,
  Text,
  XStack,
  YStack,
} from '~/components/ui/chrome'
import {
  describePostImage,
  draftPostWithAi,
  fetchPostSuggestions,
  generatePostImage,
  recordSherpaLearning,
  type PostSuggestionChip,
} from '~/lib/ai'
import type { PickedImage } from '~/lib/media/pick-image'
import { useSupabase } from '~/providers/SupabaseProvider'

type ComposeLink = { url: string; title?: string | null; description?: string | null }

export type PostComposeAiDraft = {
  content: string
  articleTitle?: string
}

const EMPTY_PHOTOS: PickedImage[] = []

type PostComposeAiBarProps = {
  mode: ComposeModeHint
  onApplyDraft: (draft: PostComposeAiDraft) => void
  onAttachGeneratedImage?: (photo: PickedImage) => void
  /** Current composer text used as AI seed when drafting. */
  seedPrompt?: string
  photos?: PickedImage[]
  photoCount?: number
  videoCount?: number
  link?: ComposeLink | null
}

/** Reject drafts that are mostly hashtags / no real caption (not LinkedIn-quality). */
function isHashtagHeavyDraft(content: string): boolean {
  const withoutTags = content
    .replace(/#[\w\u00C0-\u024F]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return withoutTags.length < 120
}

export function PostComposeAiBar({
  mode,
  onApplyDraft,
  onAttachGeneratedImage,
  seedPrompt,
  photos = EMPTY_PHOTOS,
  photoCount,
  videoCount = 0,
  link = null,
}: PostComposeAiBarProps) {
  const communityUi = useCommunityUi()
  const toast = useAppToast()
  const { user } = useSupabase()
  const [loading, setLoading] = useState(false)
  const [generatingImage, setGeneratingImage] = useState(false)
  const [chips, setChips] = useState<PostSuggestionChip[]>([])
  const [loadingChips, setLoadingChips] = useState(true)
  const [imageDataUrls, setImageDataUrls] = useState<string[]>([])
  const [imageCaption, setImageCaption] = useState('')
  const [memberContext, setMemberContext] = useState<{
    memberName: string
    headline: string
    location: string
    occupation: string
  }>({ memberName: '', headline: '', location: '', occupation: '' })

  const attachedCount = photoCount ?? photos.length
  const linkUrl = link?.url ?? ''
  const linkTitle = link?.title ?? ''
  const seed = seedPrompt?.trim() ?? ''
  const instructionMode = isComposeInstruction(seed)
  const canDraft =
    Boolean(seed) || attachedCount > 0 || videoCount > 0 || Boolean(linkUrl) || Boolean(imageCaption)
  const canGenerateImage = Boolean(onAttachGeneratedImage)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      if (!user?.id) return
      const profile = await fetchPublicProfile(user.id)
      if (cancelled) return
      setMemberContext({
        memberName: profile.data?.full_name?.trim() ?? '',
        headline: profile.data?.headline?.trim() || profile.data?.occupation?.trim() || '',
        location: profile.data?.location?.trim() ?? '',
        occupation: profile.data?.occupation?.trim() ?? '',
      })
    })()
    return () => {
      cancelled = true
    }
  }, [user?.id])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      if (!photos.length) {
        setImageDataUrls([])
        setImageCaption('')
        return
      }
      const urls = await postPhotosToDataUrls(photos, 2)
      if (cancelled) return
      setImageDataUrls(urls)
      if (!urls[0]) {
        setImageCaption('')
        return
      }
      try {
        const described = await describePostImage(urls[0])
        if (!cancelled) {
          setImageCaption(described.caption)
          void recordSherpaLearning({
            surface: 'post',
            signal: 'shown',
            suggestionText: described.caption.slice(0, 160),
            product: 'community',
            contextPage: 'compose-photo',
          })
        }
      } catch {
        if (!cancelled) setImageCaption('')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [photos])

  useEffect(() => {
    let cancelled = false
    const timer = setTimeout(() => {
      setLoadingChips(true)
      void (async () => {
        if (isComposeInstruction(seed)) {
          if (!cancelled) {
            setChips(
              composeExpansionChips(seed).map((row) => ({
                label: row.label,
                draft: row.seed,
              })),
            )
            setLoadingChips(false)
          }
          return
        }

        try {
          const rows = await fetchPostSuggestions({
            mode,
            memberName: memberContext.memberName,
            headline: memberContext.headline,
            location: memberContext.location,
            prompt: seed.slice(0, 160),
            photoCount: attachedCount,
            videoCount,
            imageDataUrls,
            imageCaption,
            link: linkUrl ? { url: linkUrl, title: linkTitle } : null,
          })
          if (cancelled) return
          const filtered = filterPostSuggestionChips(rows, seed)
          if (filtered.length > 0) {
            setChips(filtered)
            return
          }
          setChips(
            (attachedCount > 0
              ? localPhotoPostSuggestions(imageCaption)
              : localPostComposeSuggestions(mode)
            ).map((row) => ({
              label: row.label,
              draft: row.draft,
            })),
          )
        } catch {
          if (!cancelled) {
            setChips(
              (attachedCount > 0
                ? localPhotoPostSuggestions(imageCaption)
                : localPostComposeSuggestions(mode)
              ).map((row) => ({
                label: row.label,
                draft: row.draft,
              })),
            )
          }
        } finally {
          if (!cancelled) setLoadingChips(false)
        }
      })()
    }, 450)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [
    mode,
    seed,
    attachedCount,
    videoCount,
    linkUrl,
    linkTitle,
    imageDataUrls,
    imageCaption,
    memberContext.memberName,
    memberContext.headline,
    memberContext.location,
  ])

  function applyGeneratedDraft(
    result: { content: string; title: string | null },
    promptSeed: string,
  ) {
    const returned = mergeMemberHashtags(result.content.trim(), promptSeed)
    const unusable =
      !returned ||
      isLeakedComposePrompt(returned) ||
      isGenericFallbackDraft(returned) ||
      isHashtagHeavyDraft(returned)

    if (unusable) {
      toast.show('Couldn’t draft this post', {
        tone: 'error',
        message: 'SHERPA couldn’t write a full post. Tap Write with SHERPA to try again.',
      })
      return
    }

    void recordSherpaLearning({
      surface: 'post',
      signal: 'drafted',
      suggestionText: (imageCaption || returned).slice(0, 160),
      product: 'community',
      contextPage: imageDataUrls.length ? 'compose-photo' : 'compose',
    })
    onApplyDraft({
      content: returned,
      articleTitle: result.title ?? undefined,
    })
    toast.show('Draft ready', {
      tone: 'success',
      message: imageDataUrls.length
        ? 'SHERPA wrote this post from your photo.'
        : 'SHERPA rewrote your notes into a ready-to-post update.',
    })
  }

  async function generateDraft(seedOverride?: string) {
    const promptSeed = (seedOverride ?? seed).trim()
    if (!promptSeed && attachedCount < 1 && videoCount < 1 && !link?.url && !imageCaption) return

    setLoading(true)
    try {
      const prompt = buildPostDraftPrompt({
        seed: promptSeed,
        photoCount: attachedCount,
        videoCount,
        imageCaption,
        link,
      })
      const result = await draftPostWithAi({
        prompt,
        mode,
        photoCount: attachedCount,
        videoCount,
        link,
        memberName: memberContext.memberName,
        headline: memberContext.headline,
        location: memberContext.location,
        occupation: memberContext.occupation,
        imageDataUrls,
        imageCaption,
      })
      applyGeneratedDraft(result, promptSeed)
    } catch (err) {
      const message =
        err instanceof Error && err.message.trim()
          ? err.message.trim()
          : 'SHERPA couldn’t write a full post. Tap Write with SHERPA to try again.'
      toast.show('Couldn’t draft this post', {
        tone: 'error',
        message,
      })
    } finally {
      setLoading(false)
    }
  }

  async function generateImage() {
    if (!onAttachGeneratedImage || generatingImage) return
    setGeneratingImage(true)
    try {
      const prompt =
        seed ||
        imageCaption ||
        memberContext.headline ||
        'A warm professional community scene for SHEconomy'
      const generated = await generatePostImage({
        prompt,
        imageDataUrl: imageDataUrls[0] ?? null,
        imageCaption: imageCaption || null,
      })
      const photo = await dataUrlToPostPhoto(generated.dataUrl)
      onAttachGeneratedImage(photo)
      void recordSherpaLearning({
        surface: 'post',
        signal: 'drafted',
        suggestionText: `generated image: ${prompt.slice(0, 140)}`,
        product: 'community',
        contextPage: 'compose-generate-image',
      })
      toast.show('Image ready', {
        tone: 'success',
        message: 'Review the generated photo, then post when you are ready.',
      })
    } catch (err) {
      const message =
        err instanceof Error && err.message.trim()
          ? err.message.trim()
          : 'SHERPA couldn’t generate this image. Try a clearer topic.'
      toast.show('Couldn’t generate image', {
        tone: 'error',
        message,
      })
    } finally {
      setGeneratingImage(false)
    }
  }

  function applyChip(chip: PostSuggestionChip) {
    void recordSherpaLearning({
      surface: 'post',
      signal: 'accepted',
      suggestionText: chip.label,
      product: 'community',
      contextPage: attachedCount > 0 ? 'compose-photo' : 'compose',
    })
    if (
      instructionMode ||
      isComposeInstruction(chip.draft) ||
      isThinOrEchoPostDraft(chip.draft, seed) ||
      isThinOrEchoPostDraft(chip.draft, chip.label)
    ) {
      void generateDraft(chip.draft || chip.label || seed)
      return
    }
    onApplyDraft({ content: chip.draft })
  }

  return (
    <YStack gap={8} width="100%">
      <XStack alignItems="center" gap={16} flexWrap="wrap">
        <XStack
          alignItems="center"
          gap={6}
          cursor={canDraft || loading ? 'pointer' : 'default'}
          opacity={loading ? 0.7 : canDraft ? 1 : 0.45}
          pressStyle={canDraft ? { opacity: 0.85 } : undefined}
          onPress={() => {
            if (!loading && canDraft) void generateDraft()
          }}
          role="button"
          aria-label="Write with SHERPA"
          accessibilityRole="button"
          accessibilityLabel="Write with SHERPA"
          accessibilityState={{ disabled: !canDraft || loading }}
        >
          {loading ? (
            <Spinner size="small" color={communityUi.brand} />
          ) : (
            <SherpaMark size={14} color={communityUi.brand} />
          )}
          <Text fontSize={12} fontWeight="700" color={communityUi.brand}>
            {loading
              ? imageDataUrls.length
                ? 'SHERPA is reading your photo…'
                : 'SHERPA is researching…'
              : 'Write with SHERPA'}
          </Text>
        </XStack>

        {onAttachGeneratedImage ? (
          <XStack
            alignItems="center"
            gap={6}
            cursor={canGenerateImage || generatingImage ? 'pointer' : 'default'}
            opacity={generatingImage ? 0.7 : canGenerateImage ? 1 : 0.45}
            pressStyle={canGenerateImage ? { opacity: 0.85 } : undefined}
            onPress={() => {
              if (!generatingImage && canGenerateImage) void generateImage()
            }}
            role="button"
            aria-label="Generate image with SHERPA"
            accessibilityRole="button"
            accessibilityLabel="Generate image with SHERPA"
            accessibilityState={{ disabled: !canGenerateImage || generatingImage }}
          >
            {generatingImage ? (
              <Spinner size="small" color={communityUi.brand} />
            ) : (
              <Icons.Image size={14} color={communityUi.brand} />
            )}
            <Text fontSize={12} fontWeight="700" color={communityUi.brand}>
              {generatingImage ? 'SHERPA is creating an image…' : 'Generate image'}
            </Text>
          </XStack>
        ) : null}
      </XStack>

      {imageCaption ? (
        <Text fontSize={12} color={communityUi.textMuted} numberOfLines={2}>
          Photo: {imageCaption}
        </Text>
      ) : null}

      {loadingChips ? (
        <XStack paddingVertical={4}>
          <Spinner size="small" color={communityUi.brand} />
        </XStack>
      ) : chips.length > 0 ? (
        <HorizontalScrollRow gap={8}>
          {chips.map((chip) => (
            <XStack
              key={chip.label}
              paddingHorizontal={12}
              paddingVertical={8}
              borderRadius={999}
              borderWidth={1}
              borderColor={communityUi.border}
              backgroundColor={communityUi.cardBg}
              cursor="pointer"
              hoverStyle={{ backgroundColor: communityUi.hoverBg }}
              pressStyle={{ opacity: 0.85 }}
              onPress={() => applyChip(chip)}
              role="button"
              aria-label={chip.label}
            >
              <Text fontSize={12} fontWeight="600" color={communityUi.text} numberOfLines={1}>
                {chip.label}
              </Text>
            </XStack>
          ))}
        </HorizontalScrollRow>
      ) : null}
    </YStack>
  )
}
