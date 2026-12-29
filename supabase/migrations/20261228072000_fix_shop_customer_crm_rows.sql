-- profiles.username is varchar, so shop_customer_crm_rows failed with a result type mismatch.
CREATE OR REPLACE FUNCTION public.shop_customer_crm_rows(p_shop_id uuid, p_limit integer DEFAULT 200)
RETURNS TABLE (
  customer_id uuid,
  display_name text,
  username text,
  avatar_url text,
  total_orders bigint,
  total_spent numeric,
  average_order_value numeric,
  first_order_at timestamptz,
  last_order_at timestamptz,
  days_since_last_order integer,
  rfm_segment text,
  clv numeric,
  predicted_clv numeric,
  churn_score integer,
  intent_score integer,
  insight text,
  is_follower boolean,
  open_cart_value numeric,
  wishlist_count integer,
  recent_view_count integer,
  refunded_orders bigint,
  tags text[]
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  WITH ids AS (
    SELECT sa.customer_id AS uid
    FROM public.sales_analytics sa
    WHERE sa.shop_id = p_shop_id AND sa.customer_id IS NOT NULL
    UNION
    SELECT sf.user_id
    FROM public.shop_follows sf
    WHERE sf.shop_id = p_shop_id
  ),
  spend AS (
    SELECT
      sa.customer_id AS uid,
      count(DISTINCT sa.order_id)::bigint AS total_orders,
      coalesce(sum(sa.total_revenue), 0)::numeric AS total_spent,
      min(sa.ordered_at) AS first_order_at,
      max(sa.ordered_at) AS last_order_at,
      count(DISTINCT sa.order_id) FILTER (WHERE sa.is_refunded)::bigint AS refunded_orders
    FROM public.sales_analytics sa
    WHERE sa.shop_id = p_shop_id AND sa.customer_id IS NOT NULL
    GROUP BY sa.customer_id
  ),
  intent AS (
    SELECT
      i.uid,
      coalesce((
        SELECT sum(ci.total_price)
        FROM public.cart_items ci
        JOIN public.carts c ON c.id = ci.cart_id
        WHERE c.user_id = i.uid
          AND ci.shop_id = p_shop_id
          AND coalesce(ci.saved_for_later, false) = false
          AND c.status IN ('active', 'abandoned')
      ), 0)::numeric AS open_cart_value,
      coalesce((
        SELECT count(*)::integer
        FROM public.wishlists w
        JOIN public.listings l ON l.id = w.listing_id
        WHERE w.user_id = i.uid AND l.shop_id = p_shop_id
      ), 0) AS wishlist_count,
      coalesce((
        SELECT count(*)::integer
        FROM public.listing_recently_viewed v
        JOIN public.listings l ON l.id = v.listing_id
        WHERE v.user_id = i.uid
          AND l.shop_id = p_shop_id
          AND v.viewed_at >= now() - interval '7 days'
      ), 0) AS recent_view_count,
      EXISTS (
        SELECT 1
        FROM public.cart_items ci
        JOIN public.carts c ON c.id = ci.cart_id
        WHERE c.user_id = i.uid
          AND ci.shop_id = p_shop_id
          AND c.status = 'abandoned'
      ) AS abandoned
    FROM ids i
  )
  SELECT
    i.uid,
    coalesce(nullif(p.full_name, ''), nullif(p.username, ''), 'Customer')::text,
    p.username::text,
    p.avatar_url::text,
    coalesce(s.total_orders, 0),
    coalesce(s.total_spent, 0),
    CASE
      WHEN coalesce(s.total_orders, 0) > 0 THEN round(s.total_spent / s.total_orders, 2)
      ELSE 0
    END,
    s.first_order_at,
    s.last_order_at,
    CASE
      WHEN s.last_order_at IS NULL THEN NULL
      ELSE floor(extract(epoch FROM (now() - s.last_order_at)) / 86400)::integer
    END,
    public.crm_rfm_segment(
      public.crm_rfm_recency_score(
        CASE
          WHEN s.last_order_at IS NULL THEN NULL
          ELSE floor(extract(epoch FROM (now() - s.last_order_at)) / 86400)::integer
        END
      ),
      public.crm_rfm_frequency_score(coalesce(s.total_orders, 0)::integer),
      coalesce(s.total_orders, 0)::integer,
      EXISTS (SELECT 1 FROM public.shop_follows sf WHERE sf.shop_id = p_shop_id AND sf.user_id = i.uid)
    ),
    coalesce(s.total_spent, 0),
    public.crm_predicted_clv(
      coalesce(s.total_spent, 0),
      coalesce(s.total_orders, 0)::integer,
      CASE
        WHEN s.first_order_at IS NULL THEN NULL
        ELSE floor(extract(epoch FROM (now() - s.first_order_at)) / 86400)::integer
      END,
      public.crm_churn_score(
        CASE
          WHEN s.last_order_at IS NULL THEN NULL
          ELSE floor(extract(epoch FROM (now() - s.last_order_at)) / 86400)::integer
        END,
        coalesce(s.total_orders, 0)::integer,
        coalesce(s.refunded_orders, 0)::integer
      )
    ),
    public.crm_churn_score(
      CASE
        WHEN s.last_order_at IS NULL THEN NULL
        ELSE floor(extract(epoch FROM (now() - s.last_order_at)) / 86400)::integer
      END,
      coalesce(s.total_orders, 0)::integer,
      coalesce(s.refunded_orders, 0)::integer
    ),
    public.crm_intent_score(
      n.open_cart_value,
      n.wishlist_count,
      n.recent_view_count,
      CASE
        WHEN s.last_order_at IS NULL THEN NULL
        ELSE floor(extract(epoch FROM (now() - s.last_order_at)) / 86400)::integer
      END,
      n.abandoned
    ),
    public.crm_insight_text(
      public.crm_rfm_segment(
        public.crm_rfm_recency_score(
          CASE
            WHEN s.last_order_at IS NULL THEN NULL
            ELSE floor(extract(epoch FROM (now() - s.last_order_at)) / 86400)::integer
          END
        ),
        public.crm_rfm_frequency_score(coalesce(s.total_orders, 0)::integer),
        coalesce(s.total_orders, 0)::integer,
        EXISTS (SELECT 1 FROM public.shop_follows sf WHERE sf.shop_id = p_shop_id AND sf.user_id = i.uid)
      ),
      public.crm_churn_score(
        CASE
          WHEN s.last_order_at IS NULL THEN NULL
          ELSE floor(extract(epoch FROM (now() - s.last_order_at)) / 86400)::integer
        END,
        coalesce(s.total_orders, 0)::integer,
        coalesce(s.refunded_orders, 0)::integer
      ),
      public.crm_intent_score(
        n.open_cart_value,
        n.wishlist_count,
        n.recent_view_count,
        CASE
          WHEN s.last_order_at IS NULL THEN NULL
          ELSE floor(extract(epoch FROM (now() - s.last_order_at)) / 86400)::integer
        END,
        n.abandoned
      ),
      coalesce(s.total_orders, 0)::integer,
      EXISTS (SELECT 1 FROM public.shop_follows sf WHERE sf.shop_id = p_shop_id AND sf.user_id = i.uid),
      n.open_cart_value
    ),
    EXISTS (SELECT 1 FROM public.shop_follows sf WHERE sf.shop_id = p_shop_id AND sf.user_id = i.uid),
    n.open_cart_value,
    n.wishlist_count,
    n.recent_view_count,
    coalesce(s.refunded_orders, 0),
    coalesce(
      (
        SELECT array_agg(t.tag::text ORDER BY t.tag)
        FROM public.shop_customer_tags t
        WHERE t.shop_id = p_shop_id AND t.customer_id = i.uid
      ),
      ARRAY[]::text[]
    )
  FROM ids i
  LEFT JOIN spend s ON s.uid = i.uid
  LEFT JOIN intent n ON n.uid = i.uid
  LEFT JOIN public.profiles p ON p.id = i.uid
  ORDER BY coalesce(s.total_spent, 0) DESC, coalesce(s.last_order_at, to_timestamp(0)) DESC
  LIMIT greatest(coalesce(p_limit, 200), 1);
END;
$$;

REVOKE ALL ON FUNCTION public.shop_customer_crm_rows(uuid, integer) FROM PUBLIC, anon, authenticated;
