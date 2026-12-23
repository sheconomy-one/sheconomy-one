import { combineReducers, configureStore, type Reducer } from '@reduxjs/toolkit'
import {
  FLUSH,
  PAUSE,
  PERSIST,
  PURGE,
  REGISTER,
  REHYDRATE,
  persistReducer,
  persistStore,
} from 'redux-persist'

import { addressReducer } from '~/lib/address/address.store'
import { profileCompletionReducer, profileReducer } from '~/lib/profile/profile.store'
import { shopReducer } from '~/lib/shop/shop.store'
import { listingReducer } from '~/lib/listing/listing.store'
import { categoriesReducer } from '~/lib/listing/listing-categories.store'

import { persistStorage } from '~/lib/store/storage'
import { bindStore, getAsyncReducers } from '~/lib/store/inject'

import type { cmsReducer } from '~/lib/cms/cms.store'
import type { companyPageReducer } from '~/lib/company-page/company-page.store'
import type { groupReducer } from '~/lib/group/group.store'
import type { saleReducer } from '~/lib/sale-event/sale-event.store'
import type { listingAttributesReducer } from '~/lib/listing/listing-attributes.store'
import type { listingImagesReducer } from '~/lib/listing/listing-images.store'
import type { listingMaterialsReducer } from '~/lib/listing/listing-materials.store'
import type { listingPublishReducer } from '~/lib/listing/listing-publish.store'
import type { listingBulkImportReducer } from '~/lib/listing/listing-bulk-import.store'
import type { catalogSyncReducer } from '~/lib/catalog-sync/catalog-sync.store'
import type { listingVariationsReducer } from '~/lib/listing/listing-variations.store'
import type { deliveryReducer } from '~/lib/orders/delivery.store'
import type { fulfillmentReducer } from '~/lib/orders/fulfillment.store'
import type { orderIssuesReducer } from '~/lib/orders/order-issue.store'
import type { paymentReducer } from '~/lib/orders/payment.store'
import type { vendorPaymentReducer } from '~/lib/payment/payment.store'
import type { returnPolicyReducer } from '~/lib/return-policy/return-policy.store'
import type { shippingPolicyReducer } from '~/lib/shipping-policy/shipping-policy.store'
import type { listingReviewsReducer } from '~/lib/listing-reviews/listing-reviews.store'
import type { salesAnalyticsReducer } from '~/lib/sales-analytics/sales-analytics.store'
import type { discountReducer } from '~/lib/discount/discount.store'
import type { vendorShippingReducer } from '~/lib/vendor-shipping/vendor-shipping.store'
import type { shopReviewReducer } from '~/lib/shop-review/shop-review.store'
import type { vendorOrdersReducer } from '~/lib/orders/vendor-orders.store'

const completionPersistConfig = {
  key: 'profile-completion',
  storage: persistStorage,
  whitelist: ['isBasicProfileCompleted', 'isBasicProfileSkipped'],
}

const shopPersistConfig = {
  key: 'shop',
  storage: persistStorage,
  // Cache the owner's shops so the seller UI paints instantly on reload.
  whitelist: ['currentShop', 'myShops'],
}

const listingPersistConfig = {
  key: 'listing',
  storage: persistStorage,
  // Cache the owner's catalogue + form draft so the seller UI paints instantly.
  whitelist: ['myListings', 'formData'],
}

const categoriesPersistConfig = {
  key: 'categories',
  storage: persistStorage,
  // Cache the taxonomy + popular list so category pickers paint instantly.
  whitelist: ['categories', 'popularCategories', 'lastUpdated'],
}

const addressPersistConfig = {
  key: 'address',
  storage: persistStorage,
  whitelist: ['addresses', 'selectedAddressId'],
}

const coreReducers = {
  profile: profileReducer,
  profileCompletion: persistReducer(completionPersistConfig, profileCompletionReducer),
  shop: persistReducer(shopPersistConfig, shopReducer),
  address: persistReducer(addressPersistConfig, addressReducer),
  listing: persistReducer(listingPersistConfig, listingReducer),
  categories: persistReducer(categoriesPersistConfig, categoriesReducer),
}

type CoreState = {
  profile: ReturnType<typeof profileReducer>
  profileCompletion: ReturnType<typeof profileCompletionReducer>
  shop: ReturnType<typeof shopReducer>
  address: ReturnType<typeof addressReducer>
  listing: ReturnType<typeof listingReducer>
  categories: ReturnType<typeof categoriesReducer>
}

type DeferredState = {
  listingImages: ReturnType<typeof listingImagesReducer>
  listingVariations: ReturnType<typeof listingVariationsReducer>
  listingAttributes: ReturnType<typeof listingAttributesReducer>
  listingMaterials: ReturnType<typeof listingMaterialsReducer>
  listingPublish: ReturnType<typeof listingPublishReducer>
  listingBulkImport: ReturnType<typeof listingBulkImportReducer>
  catalogSync: ReturnType<typeof catalogSyncReducer>
  vendorOrders: ReturnType<typeof vendorOrdersReducer>
  vendorPayment: ReturnType<typeof vendorPaymentReducer>
  returnPolicy: ReturnType<typeof returnPolicyReducer>
  shippingPolicy: ReturnType<typeof shippingPolicyReducer>
  listingReviews: ReturnType<typeof listingReviewsReducer>
  salesAnalytics: ReturnType<typeof salesAnalyticsReducer>
  discount: ReturnType<typeof discountReducer>
  vendorShipping: ReturnType<typeof vendorShippingReducer>
  shopReview: ReturnType<typeof shopReviewReducer>
  payment: ReturnType<typeof paymentReducer>
  orderIssues: ReturnType<typeof orderIssuesReducer>
  fulfillment: ReturnType<typeof fulfillmentReducer>
  delivery: ReturnType<typeof deliveryReducer>
  cms: ReturnType<typeof cmsReducer>
  sale: ReturnType<typeof saleReducer>
  companyPage: ReturnType<typeof companyPageReducer>
  group: ReturnType<typeof groupReducer>
}

function createAppReducer() {
  return combineReducers({
    ...coreReducers,
    ...getAsyncReducers(),
  })
}

/** Dispatched on sign-out to wipe all in-memory state back to initial. */
export const RESET_STORE = 'app/resetStore' as const

export const resetStore = () => ({ type: RESET_STORE })

/**
 * Root reducer wrapper: on `RESET_STORE`, drop the entire tree so every slice
 * re-initialises. This prevents one account's cached data (e.g. the persisted
 * `currentShop`/`myShops`) from leaking into the next session after sign-out.
 */
function createRootReducer(): Reducer {
  const appReducer = createAppReducer()
  const rootReducer: Reducer = (state, action) => {
    if (action.type === RESET_STORE) {
      return appReducer(undefined, action)
    }
    return appReducer(state, action)
  }
  return rootReducer
}

export const store = configureStore({
  reducer: createRootReducer(),
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredActions: [FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER],
      },
    }),
})

bindStore(store, createRootReducer)

export const persistor = persistStore(store)

export type RootState = CoreState & DeferredState
export type AppDispatch = typeof store.dispatch
