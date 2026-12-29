import { prefetchAppCache } from '~/lib/cache/app-cache'
import { CACHE_KEYS } from '~/lib/bootstrap/cache-keys'
import { shouldSkipBackgroundPrefetch } from '~/lib/connectivity/network-quality'
import {
  chatRoutes,
  classRoutes,
  coWorkRoutes,
  commerceRoutes,
  communityRoutes,
} from '~/lib/routes'
import { scheduleIdle } from '~/lib/schedule-idle'

type WarmImport = () => Promise<unknown>

/** Screen modules for each product-root tab — shared by idle warmup and press-in prefetch. */
const PRODUCT_TAB_WARM_IMPORTS: Record<string, WarmImport> = {
  [String(commerceRoutes.home)]: () => import('~/commerce/screens/HomeScreen'),
  [String(commerceRoutes.shops)]: () => import('~/commerce/screens/ShopsBrowseScreen'),
  [String(communityRoutes.home)]: () => import('~/community/screens/CommunityFeedScreen'),
  [String(communityRoutes.network)]: () => import('~/community/screens/NetworkScreen'),
  [String(communityRoutes.jobs)]: () => import('~/community/screens/JobsScreen'),
  [String(communityRoutes.groups)]: () => import('~/community/screens/GroupsScreen'),
  [String(communityRoutes.companies)]: () => import('~/community/screens/CompaniesScreen'),
  [String(communityRoutes.events)]: () => import('~/community/screens/EventsScreen'),
  [String(communityRoutes.notifications)]: () => import('~/community/screens/NotificationsScreen'),
  [String(chatRoutes.home)]: () => import('~/chat/screens/ChatScreen'),
  [String(chatRoutes.groups)]: () => import('~/chat/screens/ChatGroupsScreen'),
  [String(chatRoutes.calls)]: () => import('~/chat/screens/CallHistoryScreen'),
  [String(classRoutes.home)]: () => import('~/class/screens/ClassesScreen'),
  [String(classRoutes.video)]: () => import('~/class/screens/ClassesScreen'),
  [String(classRoutes.audio)]: () => import('~/class/screens/ClassesScreen'),
  [String(classRoutes.playlists)]: () => import('~/class/screens/PlaylistsScreen'),
  [String(coWorkRoutes.home)]: () => import('~/co-work/screens/CoWorkScreen'),
  [String(coWorkRoutes.schedule)]: () => import('~/co-work/screens/ScheduleMeetingScreen'),
  [String(coWorkRoutes.meetings)]: () => import('~/co-work/screens/CoWorkMeetingsScreen'),
  [String(coWorkRoutes.join)]: () => import('~/co-work/screens/CoWorkJoinScreen'),
}

const warmedData = new Set<string>()

function normalizeTabPath(href: string): string {
  const [path = '/'] = href.split('?')
  const trimmed = path.replace(/\/$/, '')
  return trimmed === '' ? '/' : trimmed
}

function warmTabData(path: string): void {
  if (warmedData.has(path) || shouldSkipBackgroundPrefetch()) return
  warmedData.add(path)

  if (path === String(commerceRoutes.home) || path === '/') {
    void import('~/commerce/lib/home-loader').then((module) => module.homeLoader())
    return
  }
  if (path === String(commerceRoutes.shops) || path === '/shops') {
    void import('~/commerce/lib/shops-browse-loader').then((module) => module.shopsBrowseLoader())
    return
  }
  if (path === String(classRoutes.home) || path === '/class') {
    void import('~/class/lib/classes-route-loader').then((module) =>
      module.classesRouteLoader('video', '/class'),
    )
    return
  }
  if (path === String(communityRoutes.home) || path === '/community') {
    prefetchAppCache(`${CACHE_KEYS.community}:recent`, async () => {
      const { fetchCommunityFeedPage } = await import('~/community/lib/community')
      const result = await fetchCommunityFeedPage(0)
      return { items: result.items, page: 0, hasMore: result.hasMore }
    })
  }
}

/** Fire-and-forget dynamic import for a product tab route (safe to call repeatedly). */
export function warmProductTabRoute(href: string): void {
  const path = normalizeTabPath(href)
  const loader = PRODUCT_TAB_WARM_IMPORTS[path]
  if (loader) void loader()
  warmTabData(path)
}

/** Warm every product-root tab module and its first-page data after first paint. */
export function warmAllProductTabRoutes(): void {
  for (const path of Object.keys(PRODUCT_TAB_WARM_IMPORTS)) {
    const loader = PRODUCT_TAB_WARM_IMPORTS[path]
    if (loader) void loader()
  }
  scheduleIdle(() => {
    for (const path of Object.keys(PRODUCT_TAB_WARM_IMPORTS)) {
      warmTabData(path)
    }
  }, 350)
}
