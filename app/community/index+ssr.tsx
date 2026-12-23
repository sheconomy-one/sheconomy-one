import { lazyRouteScreen } from '~/components/navigation/LazyRouteScreen'

export default lazyRouteScreen(() =>
  import('~/community/screens/CommunityFeedScreen').then((module) => ({
    default: module.CommunityFeedScreen,
  })),
)
