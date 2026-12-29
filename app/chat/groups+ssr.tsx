import { lazyRouteScreen } from '~/components/navigation/LazyRouteScreen'

export default lazyRouteScreen(() =>
  import('~/chat/screens/ChatGroupsScreen').then((module) => ({
    default: module.ChatGroupsScreen,
  })),
)
