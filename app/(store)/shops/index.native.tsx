import { AppErrorBoundary } from '~/components/AppErrorBoundary'
import { shopsBrowseLoader } from '~/commerce/lib/shops-browse-loader'
import { ShopsBrowseScreen } from '~/commerce/screens/ShopsBrowseScreen'
import { CardGridSkeleton, YStack } from '~/components/ui/chrome'
import { useNativeLoader } from '~/hooks/useNativeLoader'
import { CACHE_KEYS } from '~/lib/bootstrap/cache-keys'

export default function ShopsNativePage() {
  const { data, loading } = useNativeLoader(shopsBrowseLoader, {
    cacheKey: CACHE_KEYS.shopsBrowse,
  })

  return (
    <AppErrorBoundary scope="Shops">
      {loading && !data ? (
        <YStack width="100%" padding="$4">
          <CardGridSkeleton count={6} />
        </YStack>
      ) : (
        <ShopsBrowseScreen initialPage={data} />
      )}
    </AppErrorBoundary>
  )
}
