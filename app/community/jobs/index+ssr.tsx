import { lazyRouteScreen } from '~/components/navigation/LazyRouteScreen'

export default lazyRouteScreen(() =>
  import('~/community/screens/JobsScreen').then((module) => ({
    default: module.JobsScreen,
  })),
)
