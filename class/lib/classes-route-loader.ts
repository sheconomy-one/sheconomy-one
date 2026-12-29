import { fetchClassesBootstrap, type ClassesBootstrapData } from '~/class/lib/classes-loader'
import {
  classesBootstrapKey,
  seedClassesPaginatedFromBootstrap,
} from '~/class/lib/classes-bootstrap-cache'
import type { MediaTab } from '~/class/lib/media-tab'
import { hydrateAppCache, peekAppCache, writeAppCache } from '~/lib/cache/app-cache'
import { peekRouteCache } from '~/lib/cache/route-cache'
import { canPaintFeedCache } from '~/lib/cache/web-hydrate'
import { pageSeo } from '~/lib/seo/seo-helpers'
import { publishSsrPageSeo } from '~/lib/seo/ssr-page-seo-slot'
import { readSsrCache, writeSsrMemoryCache } from '~/lib/ssr/ssr-memory-cache'

const CLASSES_SSR_BUDGET_MS = 8_000
const CLASSES_SSR_CACHE_KEY = '__sheconomyClassesSsrCache'
const classesSsrRefreshing = new Set<string>()

function classesSsrCache(): Map<string, { at: number; result: ClassesBootstrapData }> {
  const g = globalThis as Record<string, unknown>
  const existing = g[CLASSES_SSR_CACHE_KEY]
  if (existing instanceof Map) {
    return existing as Map<string, { at: number; result: ClassesBootstrapData }>
  }
  const created = new Map<string, { at: number; result: ClassesBootstrapData }>()
  g[CLASSES_SSR_CACHE_KEY] = created
  return created
}

export function peekClassesRouteCache(mediaType: MediaTab): ClassesBootstrapData | null {
  const cached = peekRouteCache<ClassesBootstrapData>(classesBootstrapKey(mediaType))
  if (cached && (cached.programs.length > 0 || cached.categories.length > 0)) return cached
  return null
}

export async function classesRouteLoader(
  mediaType: MediaTab,
  path: string,
): Promise<ClassesBootstrapData> {
  publishSsrPageSeo(
    pageSeo({
      title:
        path === '/class' || path === '/class/'
          ? 'Classes'
          : mediaType === 'audio'
            ? 'Audio Classes'
            : mediaType === 'video'
              ? 'Video Classes'
              : 'Classes',
    }),
    path,
  )

  const clientHit = peekClassesRouteCache(mediaType)
  if (clientHit) {
    void classesRouteLoaderFresh(mediaType)
    return clientHit
  }

  if (typeof window !== 'undefined' && canPaintFeedCache()) {
    await hydrateAppCache([classesBootstrapKey(mediaType)])
    const hydrated = peekAppCache<ClassesBootstrapData>(classesBootstrapKey(mediaType))
    if (hydrated && (hydrated.programs.length > 0 || hydrated.categories.length > 0)) {
      void classesRouteLoaderFresh(mediaType)
      return hydrated
    }
  }

  if (typeof window === 'undefined') {
    const hit = await readSsrCache(
      classesSsrCache().get(mediaType),
      `classes:${mediaType}`,
      (result) => result.programs.length > 0 || result.categories.length > 0,
      (entry) => classesSsrCache().set(mediaType, entry),
    )
    if (hit) {
      if (hit.stale && !classesSsrRefreshing.has(mediaType)) {
        classesSsrRefreshing.add(mediaType)
        void classesRouteLoaderFresh(mediaType).finally(() => classesSsrRefreshing.delete(mediaType))
      }
      return hit.result
    }
  }

  return classesRouteLoaderFresh(mediaType)
}

async function classesRouteLoaderFresh(mediaType: MediaTab): Promise<ClassesBootstrapData> {

  const pending = fetchClassesBootstrap(mediaType)
  const timed = await Promise.race([
    pending,
    new Promise<null>((resolve) => {
      setTimeout(() => resolve(null), CLASSES_SSR_BUDGET_MS)
    }),
  ])

  const bootstrap =
    timed ??
    ({
      categories: [],
      programs: [],
      featured: [],
      hasMore: true,
      error: null,
    } satisfies ClassesBootstrapData)

  if (bootstrap.programs.length || bootstrap.categories.length) {
    void writeAppCache(classesBootstrapKey(mediaType), bootstrap)
    void seedClassesPaginatedFromBootstrap(mediaType, bootstrap)
    if (typeof window === 'undefined') {
      classesSsrCache().set(mediaType, writeSsrMemoryCache(bootstrap, `classes:${mediaType}`))
    }
  }

  return bootstrap
}
