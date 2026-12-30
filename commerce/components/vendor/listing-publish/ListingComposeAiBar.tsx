import { useEffect, useState } from 'react'

import { localListingComposeSuggestions, type ListingSuggestionChip } from '~/commerce/lib/listing-compose-suggestions'
import { listingImageDraftToDataUrl } from '~/commerce/lib/listing-image-data-url'
import { SherpaMark } from '~/components/ai/SherpaMark'
import { HorizontalScrollRow } from '~/components/layout/HorizontalScrollRow'
import { useAppToast } from '~/components/ui/useAppToast'
import {
  Spinner,
  Text,
  XStack,
  YStack,
} from '~/components/ui/chrome'
import {
  draftListingFromImage,
  fetchListingSuggestions,
  recordSherpaLearning,
} from '~/lib/ai'
import type { ListingDraftFromImageResult } from '~/lib/ai/types'
import type { ListingImageDraft } from '~/lib/listing/listing.type'
import { useAppUi } from '~/lib/theme/useAppUi'
import { useSupabase } from '~/providers/SupabaseProvider'

export type ListingComposeAiApply = {
  title?: string
  description?: string
  tags?: string[]
  suggestedPriceInr?: number | null
  metaTitle?: string
  metaDescription?: string
  categoryHint?: string | null
}

type ListingComposeAiBarProps = {
  title?: string | null
  description?: string | null
  tags?: string[]
  price?: number | string | null
  images?: ListingImageDraft[]
  disabled?: boolean
  onApply: (draft: ListingComposeAiApply) => void
}

function primaryImage(images: ListingImageDraft[] | undefined): ListingImageDraft | null {
  if (!images?.length) return null
  return images.find((image) => image.is_primary) ?? images[0] ?? null
}

export function ListingComposeAiBar({
  title,
  description,
  tags,
  price,
  images,
  disabled,
  onApply,
}: ListingComposeAiBarProps) {
  const ui = useAppUi()
  const toast = useAppToast()
  const { user } = useSupabase()
  const photo = primaryImage(images)
  const photoCount = images?.length ?? 0
  const [chips, setChips] = useState<ListingSuggestionChip[]>(
    localListingComposeSuggestions({ title, description, photoCount }),
  )
  const [loadingChips, setLoadingChips] = useState(false)
  const [drafting, setDrafting] = useState(false)
  const [priceHint, setPriceHint] = useState<number | null>(null)

  useEffect(() => {
    setChips(localListingComposeSuggestions({ title, description, photoCount }))
    if (!user) return
    let cancelled = false
    const timer = setTimeout(() => {
      setLoadingChips(true)
      void fetchListingSuggestions({
        title,
        description,
        tags,
        photoCount,
        price,
      })
        .then((rows) => {
          if (cancelled) return
          if (rows.length) setChips(rows)
        })
        .catch(() => {
          // Keep local listing starters.
        })
        .finally(() => {
          if (!cancelled) setLoadingChips(false)
        })
    }, 420)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [description, photoCount, price, tags, title, user])

  function applyDraft(draft: ListingComposeAiApply, source: string) {
    onApply(draft)
    void recordSherpaLearning({
      surface: 'listing',
      signal: 'drafted',
      suggestionText: source,
      product: 'shop',
      contextPage: 'listings',
    })
  }

  async function draftFromPhoto() {
    if (!photo || drafting || disabled) return
    setDrafting(true)
    try {
      const dataUrl = await listingImageDraftToDataUrl(photo)
      const result: ListingDraftFromImageResult = await draftListingFromImage({ dataUrl })
      applyDraft(
        {
          title: result.title,
          description: result.description,
          tags: result.tags,
          suggestedPriceInr: result.suggestedPriceInr,
          metaTitle: result.metaTitle,
          metaDescription: result.metaDescription,
          categoryHint: result.categoryHint,
        },
        result.title,
      )
      if (result.suggestedPriceInr) setPriceHint(result.suggestedPriceInr)
      toast.show('Listing draft ready', {
        tone: 'success',
        message: result.priceNote
          ? result.priceNote
          : 'Review the title, description, and tags before you save.',
      })
    } catch (error) {
      toast.show('Couldn’t draft from this photo', {
        tone: 'error',
        message:
          error instanceof Error && error.message.trim()
            ? error.message.trim()
            : 'Try a clearer product picture.',
      })
    } finally {
      setDrafting(false)
    }
  }

  function applyChip(chip: ListingSuggestionChip) {
    if (disabled || drafting) return
    void recordSherpaLearning({
      surface: 'listing',
      signal: 'accepted',
      suggestionText: chip.label,
      product: 'shop',
      contextPage: 'listings',
    })
    onApply({
      title: chip.title,
      description: chip.description,
      tags: chip.tags,
    })
  }

  return (
    <YStack gap="$2">
      <XStack alignItems="center" gap="$2" flexWrap="wrap">
        <XStack
          alignItems="center"
          gap={6}
          cursor={!photo || drafting || disabled ? 'default' : 'pointer'}
          opacity={!photo || drafting || disabled ? 0.55 : 1}
          pressStyle={!photo || drafting || disabled ? undefined : { opacity: 0.85 }}
          onPress={() => {
            if (photo && !drafting && !disabled) void draftFromPhoto()
          }}
          accessibilityRole="button"
          accessibilityLabel="Draft listing from photo with SHERPA"
        >
          {drafting ? <Spinner size="small" color={ui.brand} /> : <SherpaMark size={14} color={ui.brand} />}
          <Text fontSize={12} fontWeight="700" color={ui.brand}>
            {drafting ? 'SHERPA is reading the photo…' : photo ? 'Draft from photo' : 'Add a photo to draft'}
          </Text>
        </XStack>
        <Text fontSize={11} color={ui.textMuted}>
          SHERPA suggests title, description, and tags. Review before saving.
        </Text>
        {loadingChips ? <Spinner size="small" /> : null}
      </XStack>

      {chips.length ? (
        <HorizontalScrollRow gap="$2">
          {chips.map((chip) => (
            <Text
              key={chip.label}
              onPress={() => applyChip(chip)}
              fontSize={12}
              fontWeight="600"
              color={ui.text}
              paddingHorizontal="$3"
              paddingVertical="$2"
              borderRadius={999}
              borderWidth={1}
              borderColor={ui.border}
              backgroundColor={ui.surface}
              cursor={disabled || drafting ? 'default' : 'pointer'}
              opacity={disabled || drafting ? 0.55 : 1}
              accessibilityRole="button"
              accessibilityLabel={`Use listing suggestion: ${chip.label}`}
            >
              {chip.label}
            </Text>
          ))}
        </HorizontalScrollRow>
      ) : null}

      {priceHint ? (
        <Text
          fontSize={12}
          fontWeight="600"
          color={ui.brand}
          cursor="pointer"
          onPress={() => onApply({ suggestedPriceInr: priceHint })}
        >
          {`Try suggested price ₹${priceHint}`}
        </Text>
      ) : null}
    </YStack>
  )
}
