import { describe, expect, it } from 'vitest'

import { optimizeDisplayImage } from '~/lib/media/image-optimizer'

describe('image optimizer', () => {
  it('rejects non-CloudFront sources', async () => {
    const res = await optimizeDisplayImage(
      new Request('http://localhost:8081/api/image?u=https%3A%2F%2Fexample.com%2Fa.jpg&w=640'),
    )
    expect(res.status).toBe(400)
  })

  it('accepts legacy community S3 sources', async () => {
    const source =
      'https://sheconomycommunity.s3.amazonaws.com/upload/photos/d-avatar.jpg'
    const res = await optimizeDisplayImage(
      new Request(`http://localhost:8081/api/image?u=${encodeURIComponent(source)}&w=160&q=72`),
    )
    expect([200, 302, 307]).toContain(res.status)
  }, 20_000)

  it('resizes a CloudFront original below the source payload', async () => {
    const source =
      'https://dfasp73o8frrg.cloudfront.net/listing-images/17b57bce-e772-42df-afc1-f560c6c8b902/1788353627206-fqum0adu.jpg'
    const res = await optimizeDisplayImage(
      new Request(
        `http://localhost:8081/api/image?u=${encodeURIComponent(source)}&w=480&q=72`,
      ),
    )
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toMatch(/image\//)
    const bytes = Buffer.from(await res.arrayBuffer())
    expect(bytes.byteLength).toBeGreaterThan(1000)
    expect(bytes.byteLength).toBeLessThan(180_000)
  }, 20_000)

  it('encodes product PNGs as JPEG and keeps small logos as PNG', async () => {
    const png =
      'https://dfasp73o8frrg.cloudfront.net/images/detailed/19/MORNINGGLOW_f4ew-fz.png?t=1749750935'
    const logo = 'https://dfasp73o8frrg.cloudfront.net/sheconomy-logo/brand/logo-icon.png'
    const card = await optimizeDisplayImage(
      new Request(`http://localhost:8081/api/image?u=${encodeURIComponent(png)}&w=480&q=68`),
    )
    expect(card.status).toBe(200)
    expect(card.headers.get('content-type')).toBe('image/jpeg')
    const cardBytes = Buffer.from(await card.arrayBuffer())
    expect(cardBytes.byteLength).toBeGreaterThan(1000)
    expect(cardBytes.byteLength).toBeLessThan(180_000)

    const icon = await optimizeDisplayImage(
      new Request(`http://localhost:8081/api/image?u=${encodeURIComponent(logo)}&w=160&q=76`),
    )
    expect(icon.status).toBe(200)
    expect(icon.headers.get('content-type')).toBe('image/png')
  }, 30_000)

  it('serves WebP photos that jimp cannot decode', async () => {
    const source =
      'https://dfasp73o8frrg.cloudfront.net/profile-avatars/f893b95a-6ab5-4032-8cb3-22489afe07aa/avatar-1776345696487.webp'
    const res = await optimizeDisplayImage(
      new Request(`http://localhost:8081/api/image?u=${encodeURIComponent(source)}&w=160&q=72`),
    )
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('image/webp')
  }, 20_000)

  it('returns 404 when the resize library is unavailable', async () => {
    const source =
      'https://dfasp73o8frrg.cloudfront.net/listing-images/17b57bce-e772-42df-afc1-f560c6c8b902/1788353627206-fqum0adu.jpg'
    const { vi } = await import('vitest')
    vi.resetModules()
    vi.doMock('jimp', () => {
      throw new Error('Cannot find package jimp')
    })
    const { optimizeDisplayImage: optimizeWithoutJimp } = await import('~/lib/media/image-optimizer')
    const res = await optimizeWithoutJimp(
      new Request(
        `http://localhost:8081/api/image?u=${encodeURIComponent(source)}&w=480&q=72`,
      ),
    )
    expect(res.status).toBe(404)
    vi.doUnmock('jimp')
    vi.resetModules()
  }, 20_000)
})
