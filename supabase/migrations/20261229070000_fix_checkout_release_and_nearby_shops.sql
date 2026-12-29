-- cart_items.total_price is generated, so restoring a checked-out cart failed.
CREATE OR REPLACE FUNCTION public._restore_checkout_cart(
  p_group_id uuid,
  p_cart_id uuid,
  p_order_ids uuid[]
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_cart_id IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO public.cart_items (
    cart_id, listing_id, variant_id, quantity, unit_price,
    title, image_url, shop_name, shop_id, variant_name, variant_value, item_metadata
  )
  SELECT DISTINCT ON (oi.listing_id, lv.id)
    p_cart_id, oi.listing_id,
    lv.id,
    oi.quantity, oi.unit_price,
    coalesce(oi.product_title, l.title, 'Item'), NULL::text, s.shop_name, oi.vendor_id,
    oi.variation_details->>'variant_name', oi.variation_details->>'variant_value',
    jsonb_build_object('restored_from_checkout_group', p_group_id)
  FROM public.order_items oi
  JOIN public.shops s ON s.id = oi.vendor_id
  JOIN public.listings l ON l.id = oi.listing_id
  LEFT JOIN public.listing_variations lv
    ON lv.id = nullif(oi.variation_details->>'variant_id', '')::uuid
  WHERE oi.order_id = ANY(p_order_ids)
    AND oi.quantity > 0
    AND oi.unit_price >= 0
    AND (nullif(oi.variation_details->>'variant_id', '') IS NULL OR lv.id IS NOT NULL)
    AND NOT EXISTS (
      SELECT 1 FROM public.cart_items ci
      WHERE ci.cart_id = p_cart_id
        AND ci.listing_id = oi.listing_id
        AND ci.variant_id IS NOT DISTINCT FROM lv.id
    )
  ORDER BY oi.listing_id, lv.id, oi.created_at
  ON CONFLICT (cart_id, listing_id, variant_id) DO NOTHING;
END;
$$;
REVOKE ALL ON FUNCTION public._restore_checkout_cart(uuid, uuid, uuid[]) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.release_expired_checkout_reservations()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_group record;
  v_count integer := 0;
BEGIN
  FOR v_group IN
    SELECT g.* FROM public.commerce_checkout_groups g
    WHERE g.status IN ('created', 'awaiting_payment', 'failed')
      AND g.expires_at < now()
      -- Never unwind a checkout that already received money.
      AND g.paid_at IS NULL
      AND NOT EXISTS (
        SELECT 1 FROM public.commerce_checkout_payment_steps ps
        WHERE ps.checkout_group_id = g.id AND ps.status = 'paid'
      )
      AND NOT EXISTS (
        SELECT 1 FROM public.order_payments op
        WHERE op.order_id = ANY(g.order_ids) AND op.payment_status = 'completed'
      )
    FOR UPDATE OF g SKIP LOCKED
  LOOP
    UPDATE public.listings l
    SET quantity = CASE WHEN l.quantity IS NULL THEN NULL ELSE l.quantity + r.quantity END,
        updated_at = now()
    FROM (
      SELECT listing_id, sum(quantity) AS quantity
      FROM public.inventory_reservations
      WHERE checkout_group_id = v_group.id AND status = 'reserved'
      GROUP BY listing_id
    ) r
    WHERE r.listing_id = l.id;
    UPDATE public.listing_variations lv
    SET stock = CASE WHEN lv.stock IS NULL THEN NULL ELSE lv.stock + r.quantity END,
        updated_at = now()
    FROM public.inventory_reservations r
    WHERE r.checkout_group_id = v_group.id
      AND r.variation_id = lv.id
      AND r.status = 'reserved';
    UPDATE public.inventory_reservations
    SET status = 'expired', released_at = now()
    WHERE checkout_group_id = v_group.id AND status = 'reserved';
    UPDATE public.commerce_checkout_payment_steps
    SET status = 'expired', updated_at = now()
    WHERE checkout_group_id = v_group.id AND status <> 'paid';
    UPDATE public.order_items
    SET item_status = 'cancelled', updated_at = now()
    WHERE order_id = ANY(v_group.order_ids) AND item_status = 'pending';
    UPDATE public.orders
    SET order_status = 'cancelled', updated_at = now()
    WHERE id = ANY(v_group.order_ids) AND order_status = 'pending';
    UPDATE public.order_payments
    SET payment_status = 'cancelled', updated_at = now()
    WHERE order_id = ANY(v_group.order_ids) AND payment_status IN ('pending', 'processing');
    -- Long-abandoned checkouts should not reappear in a shopper's cart.
    IF v_group.expires_at > now() - interval '7 days' THEN
      PERFORM public._restore_checkout_cart(v_group.id, v_group.cart_id, v_group.order_ids);
    END IF;
    UPDATE public.commerce_checkout_groups
    SET status = 'expired', updated_at = now()
    WHERE id = v_group.id;
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END;
$$;
REVOKE ALL ON FUNCTION public.release_expired_checkout_reservations() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_expired_checkout_reservations() TO service_role;

-- Shop columns are varchar/jsonb while this function returns text/text[].
CREATE OR REPLACE FUNCTION public.get_nearby_shops_with_ratings(
  user_lat double precision,
  user_lng double precision,
  max_distance_km integer DEFAULT 30,
  min_rating double precision DEFAULT 3.0
)
RETURNS TABLE(
  id uuid, shop_name text, shop_description text, shop_categories text[], verified boolean,
  distance double precision, average_rating double precision, total_reviews integer,
  latitude double precision, longitude double precision, city text, state text, country text,
  created_at timestamp with time zone
)
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT
    s.id,
    s.shop_name::text,
    s.shop_description::text,
    CASE
      WHEN jsonb_typeof(s.shop_categories::jsonb) = 'array' THEN ARRAY(
        SELECT c #>> '{}'
        FROM jsonb_array_elements(s.shop_categories::jsonb) AS c
        WHERE jsonb_typeof(c) = 'string'
      )
      ELSE ARRAY[]::text[]
    END,
    s.verified,
    d.km,
    coalesce(sr.avg_rating, 0.0)::double precision,
    coalesce(sr.review_count, 0)::integer,
    sa.latitude::double precision,
    sa.longitude::double precision,
    sa.city::text,
    sa.state::text,
    sa.country::text,
    s.created_at
  FROM public.shops s
  JOIN public.shop_addresses sa ON s.shop_address_id = sa.id
  CROSS JOIN LATERAL (
    SELECT 6371 * acos(least(1.0, greatest(-1.0,
      cos(radians(user_lat)) * cos(radians(sa.latitude)) * cos(radians(sa.longitude) - radians(user_lng))
      + sin(radians(user_lat)) * sin(radians(sa.latitude))
    )))::double precision AS km
  ) d
  LEFT JOIN (
    SELECT r.shop_id, avg(r.rating)::double precision AS avg_rating, count(*)::integer AS review_count
    FROM public.shop_reviews r
    WHERE r.review_status = 'approved'
    GROUP BY r.shop_id
  ) sr ON s.id = sr.shop_id
  WHERE s.is_active = true
    AND sa.latitude IS NOT NULL
    AND sa.longitude IS NOT NULL
    AND d.km <= max_distance_km
    AND coalesce(sr.avg_rating, 0.0) >= min_rating
  ORDER BY d.km ASC, coalesce(sr.avg_rating, 0.0) DESC, s.verified DESC
  LIMIT 100;
$$;

-- Addresses store coordinates in dedicated columns now.
CREATE OR REPLACE VIEW public.shop_addresses AS
SELECT
  id,
  city,
  state,
  postal_code,
  country,
  coalesce(a.latitude::double precision, nullif(a.address_metadata ->> 'latitude', '')::double precision) AS latitude,
  coalesce(a.longitude::double precision, nullif(a.address_metadata ->> 'longitude', '')::double precision) AS longitude,
  created_at,
  updated_at
FROM public.addresses a;
