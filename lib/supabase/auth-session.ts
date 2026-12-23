import { supabase } from '~/lib/supabase/client'

export type SignOutScope = 'local' | 'global' | 'others'

export async function signOut(options?: { scope?: SignOutScope }) {
  return supabase.auth.signOut({ scope: options?.scope ?? 'local' })
}

export async function getSession() {
  return supabase.auth.getSession()
}

export function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
}
