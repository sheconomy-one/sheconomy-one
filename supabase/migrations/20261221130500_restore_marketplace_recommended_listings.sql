-- Preview/home rails call this RPC. Developer was missing the function, which
-- logged a 404 on every guest home load.
CREATE OR REPLACE FUNCTION public.get_marketplace_recommended_listings(
  max_results integer DEFAULT 500
)
RETURNS TABLE (
  id uuid,
  recommendation_score numeric,
  order_count integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH order_stats AS (
    SELECT
      oi.listing_id,
      COUNT(*) FILTER (
        WHERE oi.created_at >= NOW() - INTERVAL '30 days'
          AND oi.item_status IN (
            'confirmed', 'processing', 'shipped', 'in_transit',
            'out_for_delivery', 'delivered', 'completed', 'partially_shipped'
          )
      ) AS orders_30d,
      COUNT(*) FILTER (
        WHERE oi.item_status IN (
          'confirmed', 'processing', 'shipped', 'in_transit',
          'out_for_delivery', 'delivered', 'completed', 'partially_shipped'
        )
      ) AS orders_all
    FROM order_items oi
    GROUP BY oi.listing_id
  ),
  scored AS (
    SELECT
      l.id,
      (
        COALESCE(os.orders_30d, 0) * 5.0
        + LEAST(COALESCE(os.orders_all, 0), 100) * 0.75
        + COALESCE(l.average_rating, 0) * COALESCE(l.total_reviews, 0) * 0.4
        + CASE
            WHEN COALESCE(l.average_rating, 0) >= 4.5
              AND COALESCE(l.total_reviews, 0) >= 5
            THEN 20
            ELSE 0
          END
        + CASE WHEN l.is_featured = true THEN 6 ELSE 0 END
        + CASE
            WHEN l.created_at >= NOW() - INTERVAL '14 days'
            THEN 8
            ELSE 0
          END
        + CASE WHEN s.verified IS TRUE THEN 6 ELSE 0 END
        + CASE
            WHEN COALESCE(s.average_rating, 0) >= 4.5
              AND COALESCE(s.total_reviews, 0) >= 10
            THEN 8
            ELSE 0
          END
      )::numeric AS recommendation_score,
      COALESCE(os.orders_all, 0)::integer AS order_count
    FROM listings l
    INNER JOIN shops s ON s.id = l.shop_id AND s.is_active = true
    LEFT JOIN order_stats os ON os.listing_id = l.id
    WHERE l.is_active = true
      AND l.listing_status = 'active'
      AND EXISTS (
        SELECT 1
        FROM listing_images li
        WHERE li.listing_id = l.id
      )
  )
  SELECT
    s.id,
    s.recommendation_score,
    s.order_count
  FROM scored s
  WHERE s.recommendation_score >= 8
  ORDER BY s.recommendation_score DESC, s.id
  LIMIT GREATEST(1, LEAST(max_results, 2000));
$$;

GRANT EXECUTE ON FUNCTION public.get_marketplace_recommended_listings(integer) TO anon, authenticated, service_role;
