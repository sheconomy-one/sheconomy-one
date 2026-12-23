import { lazyRouteScreen } from '~/components/navigation/LazyRouteScreen'

export default lazyRouteScreen(() =>
  import('~/community/screens/CompaniesScreen').then((module) => ({
    default: module.CompaniesScreen,
  })),
)
