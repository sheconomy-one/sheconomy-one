import { forwardRef, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Image as ExpoImage, type ImageContentFit } from 'expo-image'
import { Platform, StyleSheet, type StyleProp, type ImageStyle, type ImageSourcePropType } from 'react-native'
import type { GetProps } from 'tamagui'
import { Image as TamaguiImage } from 'tamagui'

import { isUnavailableLegacyMediaUrl, normalizePublicMediaUrl } from '~/lib/media/cdn-url'
import {
  optimizerRetryUrl,
  optimizerSizes,
  optimizerSrcSet,
  originalUrlFromOptimized,
  withDisplayImageSize,
} from '~/lib/media/display-image-url'

type TamaguiImageProps = GetProps<typeof TamaguiImage>

export type AppImageProps = Omit<TamaguiImageProps, 'src' | 'source'> & {
  /** Web-friendly alias — mapped to RN `source.uri` on native. */
  src?: string | null
  source?: ImageSourcePropType | TamaguiImageProps['source']
  alt?: string
  width?: number | string
  height?: number | string
  objectFit?: 'cover' | 'contain' | 'fill' | 'none' | 'scale-down'
  loading?: 'eager' | 'lazy'
  fetchPriority?: 'high' | 'low' | 'auto'
  decoding?: 'async' | 'sync' | 'auto'
  /** Optimizer edge when CSS width/height are percentages. */
  displayWidth?: number
  /** Stable recycling key for FlashList / expo-image native cache. */
  recyclingKey?: string
}

function numericDim(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined
}

function contentFitFor(objectFit?: AppImageProps['objectFit']): ImageContentFit {
  switch (objectFit) {
    case 'contain':
      return 'contain'
    case 'fill':
      return 'fill'
    case 'none':
      return 'none'
    case 'scale-down':
      return 'scale-down'
    default:
      return 'cover'
  }
}

function uriFromSource(source: ImageSourcePropType | undefined): string | number | null {
  if (source == null) return null
  if (typeof source === 'number') return source
  if (typeof source === 'object' && !Array.isArray(source) && 'uri' in source && typeof source.uri === 'string') {
    return source.uri
  }
  if (Array.isArray(source)) {
    for (const entry of source) {
      if (entry && typeof entry === 'object' && 'uri' in entry && typeof entry.uri === 'string') {
        return entry.uri
      }
    }
  }
  return null
}

/**
 * Cross-platform image.
 *
 * Native: `expo-image` for disk/memory cache and FlashList recycling.
 * Web: Tamagui Image (DOM-friendly `src` / `alt`).
 * Public Supabase object URLs are rewritten to CloudFront; on error we retry
 * once via the Supabase public object URL.
 */
export const Image = forwardRef<any, AppImageProps>(function Image(
  {
    src,
    source,
    width,
    height,
    alt,
    accessibilityLabel,
    objectFit: objectFitProp,
    loading = 'lazy',
    fetchPriority = 'low',
    decoding,
    displayWidth,
    style,
    onError,
    onLoad,
    borderRadius,
    recyclingKey,
    ..._rest
  },
  ref,
) {
  const resizeMode = (_rest as { resizeMode?: string }).resizeMode
  const objectFit: AppImageProps['objectFit'] =
    objectFitProp ??
    (resizeMode === 'contain' ? 'contain' : resizeMode === 'stretch' ? 'fill' : undefined)
  const resolvedDecoding = decoding ?? (fetchPriority === 'high' ? 'sync' : 'async')
  const fromSource = uriFromSource(source as ImageSourcePropType | undefined)
  const rawUri =
    (typeof src === 'string' && src.trim() ? src.trim() : undefined) ||
    (typeof fromSource === 'string' && fromSource.trim() ? fromSource.trim() : undefined)
  const preferredUri = useMemo(() => {
    if (typeof rawUri !== 'string') return rawUri
    const cdn = normalizePublicMediaUrl(rawUri)
    if (!cdn || isUnavailableLegacyMediaUrl(rawUri) || isUnavailableLegacyMediaUrl(cdn)) {
      return undefined
    }
    const w = numericDim(width)
    const h = numericDim(height)
    const hinted = numericDim(displayWidth)
    // Keep the display-size URL identical on the server and the first client paint.
    // Request CSS pixels (not 2x) so cards stay on the 320/480 cache buckets.
    const edge = hinted
      ? hinted
      : w || h
        ? Math.round(Math.max(w ?? 0, h ?? 0))
        : fetchPriority === 'high'
          ? 480
          : 320
    return withDisplayImageSize(cdn, { width: edge, quality: fetchPriority === 'high' ? 72 : 64 })
  }, [rawUri, width, height, fetchPriority, displayWidth])
  const [activeUri, setActiveUri] = useState<string | undefined>(
    typeof preferredUri === 'string' ? preferredUri : undefined,
  )
  const triedOriginalRef = useRef(false)

  useEffect(() => {
    triedOriginalRef.current = false
    setActiveUri(typeof preferredUri === 'string' ? preferredUri : undefined)
  }, [preferredUri])

  const uri = activeUri
  const setWebImageRef = useCallback(
    (node: HTMLImageElement | null) => {
      if (typeof ref === 'function') ref(node)
      else if (ref) ref.current = node
    },
    [ref],
  )

  const handleError = useCallback(
    (event?: unknown) => {
      const retry = optimizerRetryUrl(typeof activeUri === 'string' ? activeUri : undefined)
      if (retry) {
        setActiveUri((current) => (current === retry ? current : retry))
        return
      }
      // Optimizer timeouts left native cards blank. Retry the CloudFront
      // original once so the photo still paints after a failed resize.
      const original = originalUrlFromOptimized(typeof activeUri === 'string' ? activeUri : undefined)
      if (!triedOriginalRef.current && original && original !== activeUri) {
        triedOriginalRef.current = true
        setActiveUri(original)
        return
      }
      if (typeof onError === 'function') {
        ;(onError as (event?: unknown) => void)(event)
      }
    },
    [activeUri, onError],
  )

  const label = accessibilityLabel ?? alt
  const percentWidth = typeof width === 'string' && width.includes('%')
  const percentHeight = typeof height === 'string' && height.includes('%')
  /** Fill a sized parent — requires both axes to be fluid (or both unset on native). */
  const fillParentAxes = percentWidth && percentHeight
  const webRest = { ...(_rest as Record<string, unknown>) }
  delete webRest.accessibilityRole
  delete webRest.accessibilityLabel
  delete webRest.accessibilityState

  if (Platform.OS !== 'web') {
    // Prefer the original `source` for bundled `require()` assets. Packager
    // objects include `__packager_asset` / scale metadata — stripping them down
    // to `{ uri: relativePath }` makes expo-image render blank (e.g. nav BrandLogo).
    const bundledNumber =
      typeof source === 'number'
        ? source
        : typeof fromSource === 'number'
          ? fromSource
          : null
    const packagerSource =
      bundledNumber == null &&
      source != null &&
      typeof source === 'object' &&
      !Array.isArray(source) &&
      typeof preferredUri !== 'string'
        ? source
        : null
    const resolved =
      bundledNumber ??
      packagerSource ??
      (uri != null ? ({ uri } as const) : null)

    if (resolved == null) {
      return null
    }

    const w = numericDim(width)
    const h = numericDim(height)
    const radius = numericDim(borderRadius)
    const ratio = numericDim((_rest as { aspectRatio?: unknown }).aspectRatio)
    const flatStyle = (StyleSheet.flatten(style as StyleProp<ImageStyle>) ?? {}) as ImageStyle
    const styledSize = flatStyle.width != null || flatStyle.height != null
    const fillParent = fillParentAxes || (width == null && height == null && !styledSize)

    const recycleKey =
      recyclingKey ??
      (typeof uri === 'string'
        ? uri
        : typeof bundledNumber === 'number'
          ? String(bundledNumber)
          : 'image')

    return (
      <ExpoImage
        ref={ref}
        source={resolved as never}
        accessibilityLabel={label}
        contentFit={contentFitFor(objectFit)}
        cachePolicy="memory-disk"
        recyclingKey={recycleKey}
        transition={0}
        priority={fetchPriority === 'high' ? 'high' : fetchPriority === 'low' ? 'low' : 'normal'}
        onError={() => handleError()}
        onLoad={
          typeof onLoad === 'function'
            ? (event) => {
                ;(onLoad as (event: unknown) => void)(event)
              }
            : undefined
        }
        style={
          [
            fillParent
              ? {
                  position: 'absolute' as const,
                  top: 0,
                  right: 0,
                  bottom: 0,
                  left: 0,
                  ...(radius != null ? { borderRadius: radius } : null),
                }
              : {
                  width: percentWidth ? ('100%' as unknown as number) : (w ?? (width as number | undefined)),
                  height: percentHeight
                    ? ('100%' as unknown as number)
                    : (h ?? (height as number | undefined)),
                  ...(ratio != null && height == null ? { aspectRatio: ratio } : null),
                  ...(radius != null ? { borderRadius: radius } : null),
                },
            style as StyleProp<ImageStyle>,
          ] as StyleProp<ImageStyle>
        }
      />
    )
  }

  if (!uri) {
    return null
  }

  // LCP candidates stay on one URL so React does not rewrite the preload into
  // a srcset that delays discovery of the painted image.
  const srcSet = fetchPriority === 'high' ? null : optimizerSrcSet(uri)
  const sizes = fetchPriority === 'high' ? undefined : optimizerSizes(uri)

  const image = (
    <TamaguiImage
      ref={setWebImageRef}
      {...webRest}
      src={uri}
      {...(srcSet ? ({ srcSet, sizes } as Record<string, string>) : null)}
      width={width}
      height={height}
      objectFit={objectFit}
      loading={loading}
      fetchPriority={fetchPriority}
      decoding={resolvedDecoding}
      borderRadius={borderRadius}
      alt={label}
      style={
        fillParentAxes
          ? ({
              // Fill this wrapper, not a distant positioned ancestor. A static
              // 48px logo parent used to let photos grow to the page height
              // and blank the shop / listing screen.
              position: 'absolute',
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
              width: '100%',
              height: '100%',
              display: 'block',
              maxWidth: '100%',
              maxHeight: '100%',
              objectFit: objectFit ?? 'cover',
              ...(style && typeof style === 'object' ? style : null),
            } as object)
          : percentWidth
            ? ({
                width: '100%',
                height: typeof height === 'number' ? height : height ?? 'auto',
                display: 'block',
                maxWidth: '100%',
                ...(height == null && numericDim((_rest as { aspectRatio?: unknown }).aspectRatio)
                  ? { aspectRatio: numericDim((_rest as { aspectRatio?: unknown }).aspectRatio) }
                  : null),
                ...(style && typeof style === 'object' ? style : null),
              } as object)
            : style
      }
      onError={handleError}
      onLoad={onLoad}
    />
  )

  if (!fillParentAxes) return image

  return (
    <span
      style={{
        position: 'relative',
        display: 'block',
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        maxWidth: '100%',
        maxHeight: '100%',
      }}
    >
      {image}
    </span>
  )
})

Image.displayName = 'Image'
