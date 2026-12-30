import type { PostLinkPreview } from '~/community/lib/community'
import { useCommunityUi } from '~/community/lib/community-theme'
import { AutoplayVideo } from '~/components/media/AutoplayVideo'
import { getVideoEmbed, parseVideoProvider } from '~/lib/link-preview'
import { getVideoPosterUrl } from '~/lib/media/video-thumbnail'
import {
  Icons,
  Image,
  Spinner,
  Text,
  XStack,
  YStack,
} from '~/components/ui/chrome'
import { openExternalUrl } from '~/lib/platform/openUrl'

type PostLinkPreviewCardProps = {
  preview: PostLinkPreview | null
  /** Show a loading skeleton while the preview is being fetched (composer). */
  loading?: boolean
  /** When provided, renders a remove (X) button — used in the composer. */
  onRemove?: () => void
}

function hostFromUrl(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

function previewPlaySrc(preview: PostLinkPreview, embedSrc: string, kind: 'iframe' | 'file') {
  if (kind === 'file') return embedSrc
  // Watch/page URLs let AutoplayVideo derive YouTube/Vimeo ids + posters.
  return parseVideoProvider(preview.url) ? preview.url : embedSrc
}

/** professional Open Graph unfurl card for a URL shared in a post. */
export function PostLinkPreviewCard({ preview, loading, onRemove }: PostLinkPreviewCardProps) {
  const ui = useCommunityUi()

  if (loading && !preview) {
    return (
      <XStack
        alignItems="center"
        gap={10}
        borderWidth={1}
        borderColor={ui.border}
        borderRadius={12}
        padding={12}
        backgroundColor={ui.cardBg}
      >
        <Spinner size="small" color={ui.brand} />
        <Text fontSize={13} color={ui.textMuted}>
          Loading link preview…
        </Text>
      </XStack>
    )
  }

  if (!preview) return null

  const site = preview.siteName || hostFromUrl(preview.url)
  const embed = getVideoEmbed(preview)
  const coverImage = preview.image || getVideoPosterUrl(preview.url)

  const openLink = () => {
    void openExternalUrl(preview.url)
  }

  return (
    <YStack
      position="relative"
      borderWidth={1}
      borderColor={ui.border}
      borderRadius={12}
      overflow="hidden"
      backgroundColor={ui.cardBg}
    >
      {embed ? (
        <YStack width="100%" aspectRatio={16 / 9} backgroundColor="#000">
          <AutoplayVideo
            src={previewPlaySrc(preview, embed.src, embed.kind)}
            posterUrl={coverImage}
            height="100%"
            objectFit="contain"
            autoplayInView
          />
        </YStack>
      ) : coverImage ? (
        <YStack
          width="100%"
          aspectRatio={1.91}
          cursor="pointer"
          pressStyle={{ opacity: 0.9 }}
          onPress={openLink}
        >
          <Image
            src={coverImage}
            width="100%"
            height="100%"
            objectFit="cover"
            alt={preview.title ?? 'Link preview'}
          />
        </YStack>
      ) : null}

      <YStack
        paddingVertical={10}
        paddingHorizontal={12}
        gap={3}
        cursor="pointer"
        hoverStyle={{ backgroundColor: ui.hoverBg }}
        onPress={openLink}
      >
        <Text fontSize={11} fontWeight="600" color={ui.textMuted} numberOfLines={1}>
          {site.toUpperCase()}
        </Text>
        {preview.title ? (
          <Text fontSize={15} fontWeight="700" color={ui.text} numberOfLines={2}>
            {preview.title}
          </Text>
        ) : null}
        {preview.description ? (
          <Text fontSize={13} color={ui.textMuted} numberOfLines={2}>
            {preview.description}
          </Text>
        ) : null}
      </YStack>
      {onRemove ? <RemovePreviewButton onRemove={onRemove} /> : null}
    </YStack>
  )
}

function RemovePreviewButton({ onRemove }: { onRemove: () => void }) {
  return (
    <XStack
      position="absolute"
      top={8}
      right={8}
      zIndex={6}
      width={28}
      height={28}
      borderRadius={999}
      alignItems="center"
      justifyContent="center"
      backgroundColor="rgba(0,0,0,0.6)"
      cursor="pointer"
      hoverStyle={{ backgroundColor: 'rgba(0,0,0,0.75)' }}
      onPress={(e: { stopPropagation?: () => void }) => {
        e.stopPropagation?.()
        onRemove()
      }}
      aria-label="Remove link preview"
    >
      <Icons.X size={16} color="#ffffff" />
    </XStack>
  )
}
