import { lazyRouteScreen } from '~/components/navigation/LazyRouteScreen'

export default lazyRouteScreen(() =>
  import('~/community/screens/NetworkScreen').then((module) => ({
    default: module.NetworkScreen,
  })),
)
