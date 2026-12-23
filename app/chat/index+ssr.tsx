import { lazyRouteScreen } from '~/components/navigation/LazyRouteScreen'

export default lazyRouteScreen(() =>
  import('~/chat/screens/ChatScreen').then((module) => ({
    default: module.ChatScreen,
  })),
)
