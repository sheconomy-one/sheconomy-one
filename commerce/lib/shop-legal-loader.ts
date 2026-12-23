import type { LoaderProps } from 'one'

import { fetchShopDetail, type ShopLoaderResult } from '~/commerce/lib/shop-loader'
import {
  defaultShopLegalTitle,
  fetchShopLegalDocument,
  type ShopLegalDocType,
  type ShopLegalDocument,
} from '~/lib/shop/shop-legal.service'
import { pageSeo } from '~/lib/seo/seo-helpers'
import { publishSsrPageSeo } from '~/lib/seo/ssr-page-seo-slot'
import { commerceRoutes } from '~/lib/routes'

export type ShopLegalLoaderResult = {
  shop: ShopLoaderResult
  document: ShopLegalDocument | null
  docType: ShopLegalDocType
}

export async function shopLegalLoader(
  props: LoaderProps<{ slug?: string }>,
  docType: ShopLegalDocType,
): Promise<ShopLegalLoaderResult> {
  const slug = typeof props.params.slug === 'string' ? props.params.slug : props.params.slug?.[0]
  const shop = slug ? await fetchShopDetail(slug) : { data: null, error: 'Shop not found' }
  let document: ShopLegalDocument | null = null
  if (shop.data?.id) {
    const result = await fetchShopLegalDocument(shop.data.id, docType)
    document = result.data
  }
  const title = document?.title || defaultShopLegalTitle(docType)
  const shopName = shop.data?.shop_name
  publishSsrPageSeo(
    pageSeo({
      title: shopName ? `${title} · ${shopName}` : title,
      description: shopName
        ? `${title} for ${shopName} on SHEconomy.`
        : `${title} for this shop on SHEconomy.`,
      canonicalPath: shop.data
        ? `${commerceRoutes.shop(shop.data.slug ?? slug ?? '')}/${docType === 'refunds' ? 'refunds' : docType}`
        : undefined,
    }),
    props.path,
  )
  return { shop, document, docType }
}
