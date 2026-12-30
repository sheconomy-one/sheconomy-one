/** Shared cache keys for prefetch, SSR loaders, and client feed hooks. */
export const CACHE_KEYS = {
  home: 'route:home',
  categories: 'feed:categories:shop-by-v8',
  shops: 'feed:shops',
  listingFeed: (kind: string) => `feed:listings:${kind}`,
  categoryListings: (categoryId: string) => `feed:category:${categoryId}`,
  community: 'feed:community',
  shopsBrowse: 'route:shops-browse',
  listing: (slug: string) => `route:listing:${slug}`,
  shop: (slug: string) => `route:shop:${slug}`,
  category: (slug: string) => `route:category:${slug}`,
  browse: (kind: string) => `route:browse:${kind}`,
  classesVideo: 'route:classes:video',
  classesAudio: 'route:classes:audio',
  chatList: (userId: string) => `chat:list:${userId}`,
  coWorkMyMeetings: (userId: string) => `route:cowork:my-meetings:${userId}`,
  /** Per-user — never share upcoming strips across account switches. */
  coWorkUpcoming: (userId: string) => `route:cowork:upcoming:${userId}`,
  notifications: (userId: string) => `route:notifications:${userId}`,
} as const
