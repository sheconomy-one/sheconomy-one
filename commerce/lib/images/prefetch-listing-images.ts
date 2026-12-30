import {
  getListingImageUrl,
  type ListingImageDisplaySize,
} from '~/commerce/lib/images/listing-image-url'
import { getListingImageUrls } from '~/lib/listing-images'
import { prefetchImages } from '~/lib/media/image-prefetch'
import { isVideoMediaUrl } from '~/community/lib/post-media'
import {
  getNetworkQuality,
  shouldSkipBackgroundPrefetch,
} from '~/lib/connectivity/network-quality'

/** Must match the `displaySize` ListingCard renders. */
export const LISTING_CARD_DISPLAY_SIZE: ListingImageDisplaySize = {
  width: 320,
  height: 320,
  quality: 62,
  resize: 'cover',
}

/** Must match the `displaySize` ListingMobileGallery renders. */
export const LISTING_GALLERY_DISPLAY_SIZE: ListingImageDisplaySize = {
  width: 640,
  height: 640,
  quality: 72,
  resize: 'cover',
}

/** Must match the desktop product photo in ListingScreen. */
export const LISTING_DESKTOP_GALLERY_DISPLAY_SIZE: ListingImageDisplaySize = {
  width: 800,
  height: 800,
  quality: 74,
  resize: 'cover',
}

const GALLERY_PREFETCH_LIMIT = 6

type ListingImageSource = {
  image_urls?: string[] | null
  image_url?: string | null
}

function displayUrls(urls: string[], size: ListingImageDisplaySize): string[] {
  return urls
    .filter((url) => !isVideoMediaUrl(url))
    .map((url) => getListingImageUrl(url, '', size))
    .filter((url) => url && !url.startsWith('data:'))
}

/** First card image for every listing in a grid or rail. */
export function prefetchListingCardImages(listings: ReadonlyArray<ListingImageSource>): void {
  if (shouldSkipBackgroundPrefetch()) return
  const first = listings
    .map((listing) => getListingImageUrls(listing.image_urls, listing.image_url)[0])
    .filter((url): url is string => Boolean(url))
  const limit = getNetworkQuality() === 'moderate' ? 12 : first.length
  prefetchImages(displayUrls(first.slice(0, limit), LISTING_CARD_DISPLAY_SIZE))
}

/** Product-page gallery photos, ahead of opening the listing. */
export function prefetchListingGalleryImages(
  urls: ReadonlyArray<string | null | undefined>,
  options: { desktop?: boolean } = {},
): void {
  if (shouldSkipBackgroundPrefetch()) return
  const clean = urls.filter((url): url is string => typeof url === 'string' && url.trim().length > 0)
  const size = options.desktop ? LISTING_DESKTOP_GALLERY_DISPLAY_SIZE : LISTING_GALLERY_DISPLAY_SIZE
  const limit = getNetworkQuality() === 'moderate' ? 2 : GALLERY_PREFETCH_LIMIT
  prefetchImages(displayUrls(clean.slice(0, limit), size))
}
