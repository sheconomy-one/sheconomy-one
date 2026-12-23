import { peekSsrPageSeo } from '~/lib/seo/ssr-page-seo-slot'
import type { PageSeo } from '~/lib/seo/seo'

/**
 * Read page SEO published by SSR loaders (e.g. `postSeoLoader`).
 *
 * Post routes can suspend before `usePageSeo` runs, so RouteSeoTags uses this
 * during SSR for crawlers (WhatsApp / Facebook) that need `og:image` in HTML.
 */
const SSR_SEO_SCRIPT_ID = 'sheconomy-ssr-page-seo'

export function ssrPageSeoScriptId() {
  return SSR_SEO_SCRIPT_ID
}

function readClientHydrationSeo(): PageSeo | null {
  if (typeof document === 'undefined') return null
  const node = document.getElementById(SSR_SEO_SCRIPT_ID)
  const raw = node?.textContent?.trim()
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as { path?: string; seo?: PageSeo }
    const seo = parsed?.seo
    if (!seo || typeof seo.title !== 'string') return null
    const path = typeof parsed.path === 'string' ? parsed.path : ''
    if (path && window.location.pathname !== path) return null
    return seo
  } catch {
    return null
  }
}

export function readSsrLoaderPageSeo(pathname?: string | null): PageSeo | null {
  if (typeof window !== 'undefined') return readClientHydrationSeo()

  const fromLoader = peekSsrPageSeo(pathname)
  if (fromLoader) return fromLoader

  try {
    const globalIdKey = '__oneGlobalContextId'
    const serverContextsKey = '__oneServerContexts'
    const ctxKey = Symbol.for('__oneCtx')

    const store = (globalThis as { __vxrnrequestAsyncLocalStore?: { getStore?: () => unknown } })
      .__vxrnrequestAsyncLocalStore
    const id = (
      process.env.VERCEL ? (globalThis as Record<string, unknown>)[globalIdKey] : store?.getStore?.()
    ) as { [k: symbol]: { loaderData?: { seo?: PageSeo } } | undefined } | null | undefined

    if (!id) return null

    const fromId = id[ctxKey]
    const contexts = (globalThis as Record<string, WeakMap<object, { loaderData?: { seo?: PageSeo } }>>)[
      serverContextsKey
    ]
    const ctx = fromId || (id && contexts?.get?.(id as object))
    const seo = ctx?.loaderData?.seo
    if (seo && typeof seo === 'object' && typeof seo.title === 'string') {
      const expected = (pathname || '').split('?')[0]?.replace(/\/+$/, '') || '/'
      const actual = (seo.canonicalPath || '').split('?')[0]?.replace(/\/+$/, '') || ''
      if (actual && actual !== expected) return null
      return seo
    }
  } catch {
    // Not in an SSR request — ignore.
  }

  return null
}
