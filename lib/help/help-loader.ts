import { fetchHelpArticles } from '~/lib/help/support'
import type { HelpArticle, HelpAudience } from '~/lib/help/types'

export type HelpBootstrap = {
  articles: HelpArticle[]
}

export async function helpLoader(audience: HelpAudience = 'customer'): Promise<HelpBootstrap> {
  const result = await fetchHelpArticles({ audience })
  return { articles: result.articles }
}
