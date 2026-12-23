import { lazyRouteScreen } from '~/components/navigation/LazyRouteScreen'

export default lazyRouteScreen(() =>
  import('~/community/screens/SavedPostsScreen').then((module) => ({
    default: module.SavedPostsScreen,
  })),
)
