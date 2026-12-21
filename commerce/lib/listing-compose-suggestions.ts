export type ListingSuggestionChip = {
  label: string
  title?: string
  description?: string
  tags?: string[]
}

export function localListingComposeSuggestions(input: {
  title?: string | null
  description?: string | null
  photoCount?: number
}): ListingSuggestionChip[] {
  const title = (input.title ?? '').trim()
  const hasPhoto = (input.photoCount ?? 0) > 0
  const seed = title || (hasPhoto ? 'this handmade piece' : 'this product')

  return [
    {
      label: hasPhoto ? 'Photo-ready title' : 'Clear title',
      title: title || (hasPhoto ? 'Handmade piece, ready to ship' : 'Thoughtful handmade product'),
    },
    {
      label: 'Warm description',
      description: `A closer look at ${seed}: who it is for, how it is used, and what makes it special. Add size, care, and dispatch time before publishing.`,
    },
    {
      label: 'Search tags',
      tags: ['handmade', 'women-owned', hasPhoto ? 'gift' : 'shop'],
    },
  ]
}
