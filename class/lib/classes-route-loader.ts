import { fetchClassesBootstrap, type ClassesBootstrapData } from '~/class/lib/classes-loader'
import {
  classesBootstrapKey,
  seedClassesPaginatedFromBootstrap,
} from '~/class/lib/classes-bootstrap-cache'
import type { MediaTab } from '~/class/lib/media-tab'
import { writeAppCache } from '~/lib/cache/app-cache'
import { pageSeo } from '~/lib/seo/seo-helpers'
import { publishSsrPageSeo } from '~/lib/seo/ssr-page-seo-slot'

const CLASSES_SSR_BUDGET_MS = 2_200

export async function classesRouteLoader(
  mediaType: MediaTab,
  path: string,
): Promise<ClassesBootstrapData> {
  publishSsrPageSeo(
    pageSeo({
      title:
        mediaType === 'audio'
          ? 'Audio Classes'
          : mediaType === 'video'
            ? 'Video Classes'
            : 'Classes',
    }),
    path,
  )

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
  }

  return bootstrap
}
