import { useSyncExternalStore } from 'react'

import type { CallType } from '~/chat/lib/calls'

export type ActiveCall = {
  code: string
  callType: CallType
  callId?: string
  needsAnswer?: boolean
}

let active: ActiveCall | null = null
const listeners = new Set<() => void>()

function emit() {
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function peekActiveCall() {
  return active
}

export function openActiveCall(call: ActiveCall) {
  if (active?.code === call.code) return
  active = call
  emit()
}

export function closeActiveCall(code: string) {
  if (active?.code !== code) return
  active = null
  emit()
}

export function useActiveCall() {
  return useSyncExternalStore(subscribe, peekActiveCall, () => null)
}
