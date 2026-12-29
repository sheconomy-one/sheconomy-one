-- Keep profiles.follower_count / following_count / connections_count in sync
-- with the real follow and connection rows. The old connection counter ran as
-- the caller, so RLS hid the other member's profile, and followers had no
-- counter at all.

-- A counter refresh is bookkeeping, not a profile edit.
DROP TRIGGER IF EXISTS trigger_profile_incomplete ON public.profiles;
CREATE TRIGGER trigger_profile_incomplete
AFTER INSERT OR UPDATE ON public.profiles
FOR EACH ROW
WHEN (coalesce(current_setting('app.profile_counter_sync', true), '') <> 'on')
EXECUTE FUNCTION public.notify_profile_incomplete();

CREATE OR REPLACE FUNCTION public.sync_profile_network_counts(p_ids uuid[])
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id uuid;
BEGIN
  PERFORM set_config('app.profile_counter_sync', 'on', true);
  FOR v_id IN
    SELECT DISTINCT x FROM unnest(p_ids) x WHERE x IS NOT NULL ORDER BY x
  LOOP
    BEGIN
      UPDATE public.profiles p
      SET
        follower_count = c.followers,
        following_count = c.following,
        connections_count = c.connections
      FROM (
        SELECT
          (SELECT count(*) FROM public.follows f
            WHERE f.following_id = v_id AND f.status = 'active')::int AS followers,
          (SELECT count(*) FROM public.follows f
            WHERE f.follower_id = v_id AND f.status = 'active')::int AS following,
          (SELECT count(*) FROM public.connections k
            WHERE k.status = 'accepted' AND k.sender_id <> k.receiver_id
              AND (k.sender_id = v_id OR k.receiver_id = v_id))::int AS connections
      ) c
      WHERE p.id = v_id
        AND (p.follower_count IS DISTINCT FROM c.followers
          OR p.following_count IS DISTINCT FROM c.following
          OR p.connections_count IS DISTINCT FROM c.connections);
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING '[sync_profile_network_counts] %: %', SQLERRM, SQLSTATE;
    END;
  END LOOP;
  PERFORM set_config('app.profile_counter_sync', 'off', true);
END;
$$;

REVOKE ALL ON FUNCTION public.sync_profile_network_counts(uuid[]) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.trg_sync_follow_counts()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.sync_profile_network_counts(ARRAY[NEW.follower_id, NEW.following_id]);
  ELSIF TG_OP = 'DELETE' THEN
    PERFORM public.sync_profile_network_counts(ARRAY[OLD.follower_id, OLD.following_id]);
  ELSE
    PERFORM public.sync_profile_network_counts(
      ARRAY[OLD.follower_id, OLD.following_id, NEW.follower_id, NEW.following_id]);
  END IF;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_sync_connection_counts()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status = 'accepted' THEN
      PERFORM public.sync_profile_network_counts(ARRAY[NEW.sender_id, NEW.receiver_id]);
    END IF;
  ELSIF TG_OP = 'DELETE' THEN
    IF OLD.status = 'accepted' THEN
      PERFORM public.sync_profile_network_counts(ARRAY[OLD.sender_id, OLD.receiver_id]);
    END IF;
  ELSIF NEW.status = 'accepted' OR OLD.status = 'accepted' THEN
    PERFORM public.sync_profile_network_counts(
      ARRAY[OLD.sender_id, OLD.receiver_id, NEW.sender_id, NEW.receiver_id]);
  END IF;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.trg_sync_follow_counts() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.trg_sync_connection_counts() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trigger_update_connection_counts ON public.connections;
DROP TRIGGER IF EXISTS trigger_decrement_connection_counts ON public.connections;

DROP TRIGGER IF EXISTS trg_sync_connection_counts ON public.connections;
CREATE TRIGGER trg_sync_connection_counts
AFTER INSERT OR DELETE OR UPDATE OF status, sender_id, receiver_id ON public.connections
FOR EACH ROW EXECUTE FUNCTION public.trg_sync_connection_counts();

DROP TRIGGER IF EXISTS trg_sync_follow_counts ON public.follows;
CREATE TRIGGER trg_sync_follow_counts
AFTER INSERT OR DELETE OR UPDATE OF status, follower_id, following_id ON public.follows
FOR EACH ROW EXECUTE FUNCTION public.trg_sync_follow_counts();

-- Backfill in one pass without firing every row-level profile trigger.
ALTER TABLE public.profiles DISABLE TRIGGER USER;

WITH f1 AS (
  SELECT following_id AS id, count(*)::int AS n FROM public.follows WHERE status = 'active' GROUP BY 1
), f2 AS (
  SELECT follower_id AS id, count(*)::int AS n FROM public.follows WHERE status = 'active' GROUP BY 1
), cn AS (
  SELECT id, count(*)::int AS n FROM (
    SELECT sender_id AS id FROM public.connections WHERE status = 'accepted' AND sender_id <> receiver_id
    UNION ALL
    SELECT receiver_id FROM public.connections WHERE status = 'accepted' AND sender_id <> receiver_id
  ) s GROUP BY 1
), totals AS (
  SELECT p.id,
    coalesce(f1.n, 0) AS followers,
    coalesce(f2.n, 0) AS following,
    coalesce(cn.n, 0) AS connections
  FROM public.profiles p
  LEFT JOIN f1 ON f1.id = p.id
  LEFT JOIN f2 ON f2.id = p.id
  LEFT JOIN cn ON cn.id = p.id
)
UPDATE public.profiles p
SET follower_count = t.followers,
    following_count = t.following,
    connections_count = t.connections
FROM totals t
WHERE t.id = p.id
  AND (coalesce(p.follower_count, 0) <> t.followers
    OR coalesce(p.following_count, 0) <> t.following
    OR coalesce(p.connections_count, 0) <> t.connections);

ALTER TABLE public.profiles ENABLE TRIGGER USER;
