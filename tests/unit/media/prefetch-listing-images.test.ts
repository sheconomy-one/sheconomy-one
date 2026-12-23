import { beforeEach, describe, expect, it, vi } from 'vitest'

const { prefetchImages } = vi.hoisted(() => ({ prefetchImages: vi.fn() }))
vi.mock('~/lib/media/image-prefetch', () => ({ prefetchImages }))

import {
  LISTING_GALLERY_DISPLAY_SIZE,
  prefetchListingCardImages,
  prefetchListingGalleryImages,
} from '~/commerce/lib/images/prefetch-listing-images'
import { getListingImageUrl } from '~/commerce/lib/images/listing-image-url'
import { MEDIA_CDN_HOST } from '~/lib/media/cdn-url'

const photo = (name: string) => `https://${MEDIA_CDN_HOST}/listing-images/shop/${name}.jpg`

describe('listing image prefetch', () => {
  beforeEach(() => prefetchImages.mockClear())

  it('prefetches the first card image per listing at the card size', () => {
    prefetchListingCardImages([
      { image_urls: [photo('a'), photo('b')] },
      { image_url: photo('c') },
      { image_urls: [] },
    ])
    const urls = prefetchImages.mock.calls[0][0] as string[]
    expect(urls).toHaveLength(2)
    expect(urls[0]).toContain('w=320')
    expect(urls[0]).toContain('q=62')
    expect(urls.join(' ')).not.toContain(encodeURIComponent(photo('b')))
  })

  it('uses the exact gallery URLs and skips videos', () => {
    prefetchListingGalleryImages([photo('a'), `https://${MEDIA_CDN_HOST}/listing-images/shop/clip.mp4`])
    expect(prefetchImages).toHaveBeenCalledWith([
      getListingImageUrl(photo('a'), '', LISTING_GALLERY_DISPLAY_SIZE),
    ])
  })

  it('switches to the desktop gallery size', () => {
    prefetchListingGalleryImages([photo('a')], { desktop: true })
    const urls = prefetchImages.mock.calls[0][0] as string[]
    expect(urls[0]).toContain('w=800')
    expect(urls[0]).toContain('q=74')
  })
})
