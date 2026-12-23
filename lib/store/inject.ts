import type { Reducer } from '@reduxjs/toolkit'

type StoreLike = {
  replaceReducer: (nextReducer: Reducer) => void
}

const asyncReducers: Record<string, Reducer> = {}
let storeRef: StoreLike | null = null
let createRootReducer: (() => Reducer) | null = null

/** Bind the live store so feature slices can register after first paint. */
export function bindStore(store: StoreLike, factory: () => Reducer) {
  storeRef = store
  createRootReducer = factory
  if (Object.keys(asyncReducers).length > 0) {
    store.replaceReducer(factory())
  }
}

/**
 * Register a reducer the first time its feature module loads.
 * Safe to call during SSR and before the store exists.
 */
export function injectReducer(key: string, reducer: Reducer) {
  if (asyncReducers[key] === reducer) return
  asyncReducers[key] = reducer
  if (storeRef && createRootReducer) {
    storeRef.replaceReducer(createRootReducer())
  }
}

export function getAsyncReducers() {
  return asyncReducers
}
