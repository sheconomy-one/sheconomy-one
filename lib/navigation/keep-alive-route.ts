import { createContext, useContext } from 'react'

import { chatRoutes, coWorkRoutes, communityRoutes } from '~/lib/routes'

export type KeepAliveRoute = {
  path: string
  active: boolean
}

export const KeepAliveRouteContext = createContext<KeepAliveRoute | null>(null)

const KEEP_ALIVE_PATHS = new Set<string>([
  '/',
  String(communityRoutes.home),
  String(chatRoutes.home),
  String(coWorkRoutes.home),
  '/class',
])

const CLASS_CATALOG_PATHS = new Set<string>(['/class', '/class/video', '/class/audio'])

/** Product roots that stay mounted after the first visit. */
export function keepAlivePath(pathname: string | null | undefined): string | null {
  const raw = (pathname ?? '').split('?')[0] ?? ''
  const trimmed = raw.replace(/\/$/, '')
  const path = trimmed === '' ? '/' : trimmed
  // `/listing`, `/category`, and `/browse` re-export marketplace home.
  if (path === '/listing' || path === '/category' || path === '/browse') return '/'
  if (CLASS_CATALOG_PATHS.has(path)) return '/class'
  return KEEP_ALIVE_PATHS.has(path) ? path : null
}

/** Live catalog path for a keep-alive pane so Class Video/Audio stay in sync. */
export function keepAlivePanePath(
  mountPath: string,
  livePathname: string | null | undefined,
): string {
  if (mountPath !== '/class') return mountPath
  const raw = (livePathname ?? '').split('?')[0] ?? ''
  const trimmed = raw.replace(/\/$/, '')
  const path = trimmed === '' ? '/' : trimmed
  return CLASS_CATALOG_PATHS.has(path) ? path : '/class'
}

/**
 * Hidden keep-alive panes still render while another tab is on screen.
 * Prefer the pane path so scroll memory and community chrome do not follow
 * the live URL of the tab the member just opened.
 */
export function useKeepAlivePathname(livePathname: string | null | undefined): string {
  const pane = useContext(KeepAliveRouteContext)
  if (pane?.path) return pane.path
  return livePathname ?? ''
}
