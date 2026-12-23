import { getContentTeaser, listContents, type CmsContentDetail, type CmsPaginationMeta } from '~/lib/cms'
import { estimateReadTime } from '~/blog/lib/blog-utils'
import { readSsrCache, writeSsrMemoryCache } from '~/lib/ssr/ssr-memory-cache'

export type BlogListBootstrap = {
  items: CmsContentDetail[]
  meta: CmsPaginationMeta | null
}

const EMPTY_META: CmsPaginationMeta = {
  total: 0,
  page: 1,
  limit: 9,
  totalPages: 0,
  hasNextPage: false,
  hasPrevPage: false,
}

const BLOG_SSR_CACHE_KEY = '__sheconomyBlogSsrCache'
let blogSsrRefreshing = false

type BlogSsrCacheEntry = { at: number; result: BlogListBootstrap }

function blogSsrCache(): { current?: BlogSsrCacheEntry } {
  const g = globalThis as typeof globalThis & {
    [BLOG_SSR_CACHE_KEY]?: { current?: BlogSsrCacheEntry }
  }
  if (!g[BLOG_SSR_CACHE_KEY]) g[BLOG_SSR_CACHE_KEY] = {}
  return g[BLOG_SSR_CACHE_KEY]!
}

/** Public blog index payload so the first HTML includes articles and cover images. */
export async function blogListLoader(): Promise<BlogListBootstrap> {
  if (typeof window === 'undefined') {
    const hit = await readSsrCache(
      blogSsrCache().current,
      'blog-list',
      (result) => result.items.length > 0,
      (entry) => {
        blogSsrCache().current = entry
      },
    )
    if (hit) {
      if (hit.stale && !blogSsrRefreshing) {
        blogSsrRefreshing = true
        void blogListLoaderFresh().finally(() => {
          blogSsrRefreshing = false
        })
      }
      return hit.result
    }
  }

  return blogListLoaderFresh()
}

async function blogListLoaderFresh(): Promise<BlogListBootstrap> {

  const result = await listContents({
    type: 'post',
    status: 'published',
    page: 1,
    limit: 9,
    order_by: 'published_at',
    ascending: false,
  })

  const payload: BlogListBootstrap = {
    items: (result.data ?? []).map(slimBlogListItem),
    meta: result.meta ?? EMPTY_META,
  }

  if (typeof window === 'undefined' && payload.items.length) {
    blogSsrCache().current = writeSsrMemoryCache(payload, 'blog-list')
  }

  return payload
}

/** Keep list HTML small: cards only need a teaser and a read-time stand-in. */
function slimBlogListItem(item: CmsContentDetail): CmsContentDetail {
  const teaser = getContentTeaser(item, 280)
  const minutes = estimateReadTime(item.body || teaser)
  return {
    ...item,
    excerpt: item.excerpt?.trim() || teaser,
    body: teaser,
    read_minutes: minutes,
  }
}
