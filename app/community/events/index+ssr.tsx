import { lazyRouteScreen } from '~/components/navigation/LazyRouteScreen'

export default lazyRouteScreen(() =>
  import('~/community/screens/EventsScreen').then((module) => ({
    default: module.EventsScreen,
  })),
)
