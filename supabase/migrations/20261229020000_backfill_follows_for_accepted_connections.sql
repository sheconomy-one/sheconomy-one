-- Accepted connections should follow both ways. Older accepts never created the
-- follow rows, so backfill any missing pair without touching blocked/muted follows
-- and without sending a burst of "new follower" notifications.

ALTER TABLE public.follows DISABLE TRIGGER trg_notify_new_follower;

INSERT INTO public.follows (follower_id, following_id, status)
SELECT p.follower_id, p.following_id, 'active'
FROM (
  SELECT sender_id AS follower_id, receiver_id AS following_id
  FROM public.connections
  WHERE status = 'accepted'
  UNION
  SELECT receiver_id, sender_id
  FROM public.connections
  WHERE status = 'accepted'
) p
WHERE p.follower_id <> p.following_id
  AND EXISTS (SELECT 1 FROM auth.users u WHERE u.id = p.follower_id)
  AND EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.id = p.follower_id)
  AND EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.id = p.following_id)
ON CONFLICT (follower_id, following_id) DO NOTHING;

ALTER TABLE public.follows ENABLE TRIGGER trg_notify_new_follower;
