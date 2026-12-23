import { lazyRouteScreen } from '~/components/navigation/LazyRouteScreen'

export default lazyRouteScreen(() =>
  import('~/community/screens/PeopleScreen').then((module) => ({
    default: module.PeopleScreen,
  })),
)
