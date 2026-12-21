-- SHErpa self-training events. Owner-only. Developer apply first.

CREATE TABLE IF NOT EXISTS public.sherpa_learning_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  surface text NOT NULL,
  product text,
  context_page text,
  signal text NOT NULL,
  suggestion_id text,
  suggestion_text text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sherpa_learning_events_surface_check
    CHECK (surface IN ('tab', 'comment', 'post', 'listing', 'chat', 'meeting', 'shop')),
  CONSTRAINT sherpa_learning_events_signal_check
    CHECK (signal IN ('accepted', 'shown', 'dismissed', 'drafted', 'helpful', 'not_helpful')),
  CONSTRAINT sherpa_learning_events_product_check
    CHECK (
      product IS NULL
      OR product IN ('commerce', 'community', 'chat', 'class', 'cowork', 'shop', 'account')
    )
);

CREATE INDEX IF NOT EXISTS sherpa_learning_events_user_surface_idx
  ON public.sherpa_learning_events (user_id, surface, created_at DESC);

ALTER TABLE public.sherpa_learning_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS sherpa_learning_events_own ON public.sherpa_learning_events;
CREATE POLICY sherpa_learning_events_own
  ON public.sherpa_learning_events
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.sherpa_learning_events TO authenticated;

CREATE OR REPLACE FUNCTION public.record_smart_suggestion_feedback(
  p_suggestion_id uuid,
  p_helpful boolean DEFAULT true
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  usage integer;
  prev_rate numeric;
  next_rate numeric;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in required';
  END IF;

  SELECT coalesce(usage_count, 0), coalesce(success_rate, 0)
    INTO usage, prev_rate
  FROM public.smart_suggestions
  WHERE id = p_suggestion_id
    AND is_active IS TRUE
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  usage := usage + 1;
  next_rate := least(
    1,
    greatest(0, (prev_rate * (usage - 1) + CASE WHEN p_helpful THEN 1 ELSE 0 END) / usage)
  );

  UPDATE public.smart_suggestions
  SET usage_count = usage,
      success_rate = next_rate,
      updated_at = now()
  WHERE id = p_suggestion_id;
END;
$$;

REVOKE ALL ON FUNCTION public.record_smart_suggestion_feedback(uuid, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_smart_suggestion_feedback(uuid, boolean) TO authenticated;

INSERT INTO public.smart_suggestions (
  product, context_page, suggestion_text, suggestion_action, icon_name, priority, is_active, usage_count, success_rate, user_type
)
SELECT *
FROM (
  VALUES
    ('shop', 'listings', 'Draft from photo', 'Draft this listing from a product photo', 'image', 1, true, 0, 0.50, 'vendor'),
    ('shop', 'listings', 'Title ideas', 'Suggest stronger listing titles for my product', 'sparkles', 2, true, 0, 0.50, 'vendor'),
    ('community', 'compose', 'Write a post', 'Help me write a community post', 'sparkles', 1, true, 0, 0.50, 'customer'),
    ('community', 'compose', 'Photo caption', 'Write a post for the photos I attached', 'image', 2, true, 0, 0.50, 'customer'),
    ('community', 'feed', 'Comment ideas', 'Suggest a thoughtful comment for this post', 'message', 1, true, 0, 0.50, 'customer'),
    ('cowork', 'schedule', 'Draft meeting', 'Help me draft a professional meeting agenda', 'calendar', 1, true, 0, 0.50, 'customer')
) AS seed(product, context_page, suggestion_text, suggestion_action, icon_name, priority, is_active, usage_count, success_rate, user_type)
WHERE NOT EXISTS (
  SELECT 1
  FROM public.smart_suggestions existing
  WHERE existing.product = seed.product
    AND existing.context_page = seed.context_page
    AND existing.suggestion_text = seed.suggestion_text
);
