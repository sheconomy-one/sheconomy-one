import { lazyRouteScreen } from '~/components/navigation/LazyRouteScreen'

export default lazyRouteScreen(() =>
  import('~/community/screens/GroupsScreen').then((module) => ({
    default: module.GroupsScreen,
  })),
)
