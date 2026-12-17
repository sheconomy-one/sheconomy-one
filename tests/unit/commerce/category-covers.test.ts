import { describe, expect, it, vi } from 'vitest'

type QueryResult = { data: unknown; error: null }

const fromMock = vi.fn()

vi.mock('~/lib/supabase', () => ({
  supabase: {
    from: (...args: unknown[]) => fromMock(...args),
  },
}))

vi.mock('~/lib/supabase/client', () => ({
  supabase: {
    from: (...args: unknown[]) => fromMock(...args),
  },
}))

import {
  fetchCategoriesPage,
  subscribeToStorefrontCategoryCoverUpdates,
} from '~/commerce/lib/commerce'

function makeQuery(result: Promise<QueryResult>) {
  const query: Record<string, unknown> = {}
  const self = () => query

  Object.assign(query, {
    select: vi.fn(self),
    eq: vi.fn(self),
    order: vi.fn(self),
    limit: vi.fn(self),
    in: vi.fn(self),
    then: (
      resolve: (value: QueryResult) => unknown,
      reject: (reason: unknown) => unknown,
    ) => result.then(resolve, reject),
  })

  return query
}

describe('storefront category covers', () => {
  it('renders category rows before covers resolve, then refreshes with listing photos', async () => {
    const categories = Array.from({ length: 8 }, (_, index) => ({
      category_id: `category-${index}`,
      category: `Category ${index}`,
      category_image_url: null,
      category_icon: null,
      seo_name: null,
      parent_id: null,
      position: index,
    }))
    const counts = categories.map(({ category_id }) => ({
      category_id,
      product_count: 1,
    }))

    let resolveImages: (result: QueryResult) => void = () => {}
    const images = new Promise<QueryResult>((resolve) => {
      resolveImages = resolve
    })
    const listingImagesQuery = vi.fn()

    fromMock.mockImplementation((table: string) => {
      if (table === 'categories') {
        return makeQuery(Promise.resolve({ data: categories, error: null }))
      }
      if (table === 'categories_with_counts') {
        return makeQuery(Promise.resolve({ data: counts, error: null }))
      }
      if (table === 'category_assignments') {
        return makeQuery(
          Promise.resolve({ data: [{ listing_id: 'listing-1' }], error: null }),
        )
      }
      if (table === 'listing_images') {
        listingImagesQuery()
        return makeQuery(images)
      }
      throw new Error(`Unexpected table: ${table}`)
    })

    const onCoversUpdated = vi.fn()
    const unsubscribe = subscribeToStorefrontCategoryCoverUpdates(onCoversUpdated)

    try {
      const firstPage = await fetchCategoriesPage(0, 8)
      expect(firstPage.items).toHaveLength(8)
      expect(firstPage.items[4]?.category_image_url).toBeNull()

      await vi.waitFor(() => expect(listingImagesQuery).toHaveBeenCalledOnce())
      resolveImages({
        data: [
          {
            listing_id: 'listing-1',
            image_url:
              'https://zsaqrrzwygzwrlzgymxk.supabase.co/storage/v1/object/public/listing-images/test.jpg',
            is_primary: true,
            display_order: 0,
          },
        ],
        error: null,
      })

      await vi.waitFor(() => expect(onCoversUpdated).toHaveBeenCalledOnce())
      const refreshedPage = await fetchCategoriesPage(0, 8)
      expect(refreshedPage.items[4]?.category_image_url).toContain('/listing-images/test.jpg')
    } finally {
      unsubscribe()
    }
  })
})
