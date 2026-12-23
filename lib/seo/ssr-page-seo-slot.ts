import type { PageSeo } from '~/lib/seo/seo'

const SSR_PAGE_SEO_KEY = '__sheconomySsrPageSeo'

type SsrPageSeoSlot = {
  seo: PageSeo
  path: string | null
}

function normalizeSeoPath(path: string | null | undefined): string | null {
  if (!path) return null
  const trimmed = path.split('?')[0]?.replace(/\/+$/, '') || '/'
  return trimmed || '/'
}

/** Publish SEO from an SSR loader before the route tree finishes rendering. */
export function publishSsrPageSeo(seo: PageSeo | null, path?: string | null) {
  if (typeof window !== 'undefined') return
  if (seo) {
    const slot: SsrPageSeoSlot = {
      seo,
      path: normalizeSeoPath(path ?? seo.canonicalPath ?? null),
    }
    ;(globalThis as Record<string, SsrPageSeoSlot | null>)[SSR_PAGE_SEO_KEY] = slot
  } else {
    delete (globalThis as Record<string, SsrPageSeoSlot | null>)[SSR_PAGE_SEO_KEY]
  }
}

/** Read SEO published by `publishSsrPageSeo` (SSR only). */
export function peekSsrPageSeo(pathname?: string | null): PageSeo | null {
  if (typeof window !== 'undefined') return null
  const slot = (globalThis as Record<string, SsrPageSeoSlot | undefined>)[SSR_PAGE_SEO_KEY]
  const seo = slot?.seo
  if (!seo || typeof seo.title !== 'string') return null
  const expected = normalizeSeoPath(pathname)
  const actual = normalizeSeoPath(slot?.path)
  // Unscoped leftovers from a previous SSR request must not leak onto other routes.
  if (expected && actual && expected !== actual) {
    const canonical = normalizeSeoPath(seo.canonicalPath)
    if (canonical !== expected) return null
  }
  if (expected && !actual) return null
  return seo
}
