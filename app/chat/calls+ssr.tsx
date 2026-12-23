import { lazyRouteScreen } from '~/components/navigation/LazyRouteScreen'

export default lazyRouteScreen(() =>
  import('~/chat/screens/CallHistoryScreen').then((module) => ({
    default: module.CallHistoryScreen,
  })),
)
