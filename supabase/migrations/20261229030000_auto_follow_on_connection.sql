-- Sending a connection request follows the receiver. Accepting it follows both
-- ways. Done in the database so every client and accept path behaves the same,
-- and so the accepting user can create the sender's follow under follows RLS.

CREATE OR REPLACE FUNCTION public.auto_follow_on_connection()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.sender_id = NEW.receiver_id THEN
    RETURN NEW;
  END IF;

  BEGIN
    IF (TG_OP = 'INSERT' AND NEW.status IN ('pending', 'accepted'))
      OR (TG_OP = 'UPDATE' AND NEW.status = 'accepted' AND OLD.status IS DISTINCT FROM 'accepted')
    THEN
      INSERT INTO public.follows (follower_id, following_id, status)
      VALUES (NEW.sender_id, NEW.receiver_id, 'active')
      ON CONFLICT (follower_id, following_id) DO NOTHING;

      IF NEW.status = 'accepted' THEN
        INSERT INTO public.follows (follower_id, following_id, status)
        VALUES (NEW.receiver_id, NEW.sender_id, 'active')
        ON CONFLICT (follower_id, following_id) DO NOTHING;
      END IF;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING '[auto_follow_on_connection] %: %', SQLERRM, SQLSTATE;
  END;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.auto_follow_on_connection() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_auto_follow_on_connection ON public.connections;
CREATE TRIGGER trg_auto_follow_on_connection
AFTER INSERT OR UPDATE OF status ON public.connections
FOR EACH ROW EXECUTE FUNCTION public.auto_follow_on_connection();
