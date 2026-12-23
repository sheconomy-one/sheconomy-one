export function buildAiSearchHref(query: string): string {
  const params = new URLSearchParams()
  const q = query.trim()
  if (q) params.set('q', q)
  params.set('mode', 'ai')
  params.set('scope', 'all')
  return `/search?${params.toString()}`
}
