import { Platform } from 'react-native'

/** Hint the browser to fetch the LCP image while HTML is still parsing. */
export function LcpImagePreload({ href }: { href?: string | null }) {
  if (Platform.OS !== 'web' || !href) return null
  return (
    <link
      rel="preload"
      as="image"
      href={href}
      {...({ fetchPriority: 'high' } as Record<string, string>)}
    />
  )
}
