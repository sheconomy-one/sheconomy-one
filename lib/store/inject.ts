import type { Reducer } from '@reduxjs/toolkit'

type StoreLike = {
  replaceReducer: (nextReducer: Reducer) => void
}

type InjectRegistry = {
  asyncReducers: Record<string, Reducer>
  storeRef: StoreLike | null
  createRootReducer: (() => Reducer) | null
}

// Kept on globalThis so a re-evaluated module (HMR, duplicated chunk) still
// injects into the live store instead of leaving slices undefined.
const REGISTRY_KEY = '__sheconomyInjectRegistry'
const globalScope = globalThis as unknown as Record<string, InjectRegistry | undefined>
const registry: InjectRegistry = (globalScope[REGISTRY_KEY] ??= {
  asyncReducers: {},
  storeRef: null,
  createRootReducer: null,
})

/** Bind the live store so feature slices can register after first paint. */
export function bindStore(store: StoreLike, factory: () => Reducer) {
  registry.storeRef = store
  registry.createRootReducer = factory
  if (Object.keys(registry.asyncReducers).length > 0) {
    store.replaceReducer(factory())
  }
}

/**
 * Register a reducer the first time its feature module loads.
 * Safe to call during SSR and before the store exists.
 */
export function injectReducer(key: string, reducer: Reducer) {
  if (registry.asyncReducers[key] === reducer) return
  registry.asyncReducers[key] = reducer
  if (registry.storeRef && registry.createRootReducer) {
    registry.storeRef.replaceReducer(registry.createRootReducer())
  }
}

export function getAsyncReducers() {
  return registry.asyncReducers
}
