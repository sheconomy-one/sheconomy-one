-- jsonb_agg cannot ORDER BY / LIMIT on the same SELECT in this Postgres build.
-- Aggregate from a bounded subquery so public shop pages stop returning HTTP 400.

CREATE OR REPLACE FUNCTION public.get_shop_reviews_public(
  p_shop_id uuid,
  p_limit integer DEFAULT 10,
  p_page integer DEFAULT 1,
  p_min_rating integer DEFAULT NULL,
  p_max_rating integer DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_reviews JSONB;
  v_total_count integer;
  v_result JSONB;
  v_offset integer;
BEGIN
  v_offset := GREATEST((GREATEST(p_page, 1) - 1) * GREATEST(p_limit, 1), 0);

  IF p_shop_id IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Shop ID is required',
      'reviews', '[]'::jsonb,
      'pagination', jsonb_build_object(
        'page', p_page,
        'limit', p_limit,
        'total', 0,
        'hasMore', false
      )
    );
  END IF;

  SELECT COUNT(*)
  INTO v_total_count
  FROM public.shop_reviews r
  WHERE r.shop_id = p_shop_id
    AND r.review_status = 'approved'
    AND (p_min_rating IS NULL OR r.rating >= p_min_rating)
    AND (p_max_rating IS NULL OR r.rating <= p_max_rating);

  SELECT COALESCE(jsonb_agg(review_row.payload), '[]'::jsonb)
  INTO v_reviews
  FROM (
    SELECT jsonb_build_object(
      'review_id', r.id,
      'shop_id', r.shop_id,
      'reviewer_id', r.reviewer_id,
      'reviewer_name', COALESCE(p.full_name, p.username, 'Anonymous'),
      'reviewer_avatar', p.avatar_url,
      'rating', r.rating,
      'title', r.title,
      'review_text', r.review_text,
      'product_quality_rating', r.product_quality_rating,
      'customer_service_rating', r.customer_service_rating,
      'shipping_speed_rating', r.shipping_speed_rating,
      'value_for_money_rating', r.value_for_money_rating,
      'is_verified_purchase', r.is_verified_purchase,
      'review_status', r.review_status::text,
      'helpful_count', r.helpful_count,
      'not_helpful_count', r.not_helpful_count,
      'review_images', r.review_images,
      'created_at', r.created_at,
      'updated_at', r.updated_at,
      'has_response', (resp.id IS NOT NULL),
      'response_text', resp.response_text,
      'response_created_at', resp.created_at
    ) AS payload
    FROM public.shop_reviews r
    LEFT JOIN public.profiles p ON r.reviewer_id = p.id
    LEFT JOIN public.shop_review_responses resp ON r.id = resp.review_id AND resp.is_public = true
    WHERE r.shop_id = p_shop_id
      AND r.review_status = 'approved'
      AND (p_min_rating IS NULL OR r.rating >= p_min_rating)
      AND (p_max_rating IS NULL OR r.rating <= p_max_rating)
    ORDER BY r.created_at DESC
    LIMIT GREATEST(p_limit, 1)
    OFFSET v_offset
  ) AS review_row;

  v_result := jsonb_build_object(
    'success', true,
    'reviews', COALESCE(v_reviews, '[]'::jsonb),
    'pagination', jsonb_build_object(
      'page', p_page,
      'limit', p_limit,
      'total', v_total_count,
      'hasMore', (GREATEST(p_page, 1) * GREATEST(p_limit, 1)) < v_total_count
    )
  );

  RETURN v_result;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_shop_reviews_public(uuid, integer, integer, integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_shop_reviews_public(uuid, integer, integer, integer, integer) TO anon, authenticated, service_role;
