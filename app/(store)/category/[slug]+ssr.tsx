import { useGlobalSearchParams } from 'one'

import { categoryLoader, peekCategoryLoaderCache } from '~/commerce/lib/category-loader'
import { listingBrowseFiltersFromRouteParams } from '~/commerce/lib/filters'
import { CategoryScreen } from '~/commerce/screens/CategoryScreen'
import { SpaLoaderScreen } from '~/components/navigation/SpaLoaderScreen'

export async function loader(props: Parameters<typeof categoryLoader>[0]) {
  return categoryLoader(props)
}

function CategoryPageBody({
  initial,
}: {
  initial: Awaited<ReturnType<typeof categoryLoader>> | null
}) {
  const params = useGlobalSearchParams()
  const filters = listingBrowseFiltersFromRouteParams(params, { exclude: ['slug'] })
  return <CategoryScreen filters={filters} initial={initial} />
}

export default function CategoryPage() {
  return (
    <SpaLoaderScreen loader={loader} readCache={peekCategoryLoaderCache}>
      {(initial) => <CategoryPageBody initial={initial} />}
    </SpaLoaderScreen>
  )
}
