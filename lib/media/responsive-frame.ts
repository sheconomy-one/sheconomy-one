/** Shared media-frame sizing so photos and videos scale with the container. */

export const FEED_IMAGE_MIN_HEIGHT = 180
export const FEED_IMAGE_MAX_HEIGHT = 560
export const FEED_VIDEO_MIN_HEIGHT = 160
export const FEED_VIDEO_MAX_HEIGHT = 480

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max)
}

/** 16:9 video / embed height for the current container width. */
export function feedVideoFrameHeight(containerWidth: number): number {
  const width = Math.max(containerWidth, 1)
  return Math.round(clamp(width * (9 / 16), FEED_VIDEO_MIN_HEIGHT, FEED_VIDEO_MAX_HEIGHT))
}

/**
 * Image frame height from container width and optional natural aspect (w/h).
 * Unknown aspect uses a 4:5 portrait fallback so SSR and first paint stay stable.
 */
export function feedImageFrameHeight(
  containerWidth: number,
  aspect?: number | null,
  maxHeight: number = FEED_IMAGE_MAX_HEIGHT,
): number {
  const width = Math.max(containerWidth, 1)
  const max = Math.min(maxHeight, FEED_IMAGE_MAX_HEIGHT, Math.round(width * 1.35))
  const min = Math.min(FEED_IMAGE_MIN_HEIGHT, max)
  const ratio = aspect && aspect > 0 ? aspect : 4 / 5
  return Math.round(clamp(width / ratio, min, max))
}

/** True when the photo is taller than the max frame and should fill by cropping. */
export function feedImageNeedsCover(
  containerWidth: number,
  aspect?: number | null,
): boolean {
  if (!aspect || aspect <= 0) return false
  const width = Math.max(containerWidth, 1)
  return width / aspect > feedImageFrameHeight(width, aspect) + 1
}

/** Carousel slides share one stable box sized from the container. */
export function feedCarouselFrameHeight(
  containerWidth: number,
  hasVideo: boolean,
  viewportHeight?: number,
): number {
  if (hasVideo) return feedVideoFrameHeight(containerWidth)
  const maxHeight =
    viewportHeight && viewportHeight > 0
      ? Math.round(viewportHeight * 0.85)
      : FEED_IMAGE_MAX_HEIGHT
  return feedImageFrameHeight(containerWidth, 4 / 5, maxHeight)
}
