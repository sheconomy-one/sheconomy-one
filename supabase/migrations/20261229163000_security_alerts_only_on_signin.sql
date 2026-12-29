-- Heartbeats were rewriting profiles.device_info on every tab focus. Mac vs
-- iPhone (and each browser origin) then looked like a brand-new sign-in and
-- fired security_alert toasts. Record last-seen on heartbeat, and alert only
-- when a device signs in for the first time or returns after revoke.

DROP FUNCTION IF EXISTS public.record_auth_login_session(
  text, text, text, text, text, text, text, jsonb
);

CREATE OR REPLACE FUNCTION public.record_auth_login_session(
  p_device_id text,
  p_device_label text DEFAULT NULL,
  p_platform text DEFAULT 'web',
  p_user_agent text DEFAULT NULL,
  p_auth_session_id text DEFAULT NULL,
  p_provider text DEFAULT NULL,
  p_ip text DEFAULT NULL,
  p_geo jsonb DEFAULT NULL,
  p_heartbeat boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_existing public.auth_login_sessions%ROWTYPE;
  v_row public.auth_login_sessions%ROWTYPE;
  v_is_suspicious boolean := false;
  v_known_count integer := 0;
  v_is_refresh boolean := false;
  v_had_existing boolean := false;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_device_id IS NULL OR length(trim(p_device_id)) = 0 THEN
    RAISE EXCEPTION 'device_id required';
  END IF;

  SELECT * INTO v_existing
  FROM public.auth_login_sessions
  WHERE user_id = v_user_id AND device_id = p_device_id
  LIMIT 1;

  v_had_existing := v_existing.id IS NOT NULL;

  -- Existing unrevoked sessions are heartbeats even for older clients that
  -- still call this RPC without p_heartbeat.
  v_is_refresh := coalesce(p_heartbeat, false)
    OR (v_had_existing AND v_existing.revoked_at IS NULL);

  SELECT count(*) INTO v_known_count
  FROM public.auth_login_sessions
  WHERE user_id = v_user_id
    AND revoked_at IS NULL
    AND device_id <> p_device_id;

  IF NOT v_is_refresh THEN
    IF NOT v_had_existing AND v_known_count > 0 THEN
      v_is_suspicious := true;
    ELSIF v_had_existing
          AND p_ip IS NOT NULL
          AND v_existing.ip IS NOT NULL
          AND split_part(p_ip, '.', 1) || '.' || split_part(p_ip, '.', 2)
              IS DISTINCT FROM
              split_part(v_existing.ip, '.', 1) || '.' || split_part(v_existing.ip, '.', 2)
          AND v_known_count > 0 THEN
      v_is_suspicious := true;
    END IF;
  END IF;

  INSERT INTO public.auth_login_sessions AS s (
    user_id, auth_session_id, device_id, device_label, platform,
    user_agent, ip, geo, is_suspicious, revoked_at, last_seen_at
  )
  VALUES (
    v_user_id, p_auth_session_id, p_device_id, p_device_label, coalesce(p_platform, 'web'),
    p_user_agent, p_ip, p_geo, v_is_suspicious, NULL, now()
  )
  ON CONFLICT (user_id, device_id) DO UPDATE SET
    auth_session_id = coalesce(EXCLUDED.auth_session_id, s.auth_session_id),
    device_label = coalesce(EXCLUDED.device_label, s.device_label),
    platform = coalesce(EXCLUDED.platform, s.platform),
    user_agent = coalesce(EXCLUDED.user_agent, s.user_agent),
    ip = coalesce(EXCLUDED.ip, s.ip),
    geo = coalesce(EXCLUDED.geo, s.geo),
    is_suspicious = CASE WHEN EXCLUDED.is_suspicious THEN true ELSE s.is_suspicious END,
    revoked_at = NULL,
    last_seen_at = now()
  RETURNING * INTO v_row;

  IF NOT v_is_refresh THEN
    BEGIN
      PERFORM public.update_login_info(
        user_id := v_user_id,
        ip_address := p_ip,
        device_information := jsonb_build_object(
          'device_id', p_device_id,
          'device_label', p_device_label,
          'platform', p_platform,
          'user_agent', p_user_agent,
          'provider', p_provider
        ),
        location_info := p_geo
      );
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;

    INSERT INTO public.auth_audit_logs (action, user_id, identifier, ip, provider, user_agent, meta)
    VALUES (
      CASE WHEN v_is_suspicious THEN 'login_suspicious' ELSE 'login_success' END,
      v_user_id,
      p_device_id,
      p_ip,
      p_provider,
      p_user_agent,
      jsonb_build_object(
        'device_label', p_device_label,
        'platform', p_platform,
        'session_id', v_row.id,
        'is_suspicious', v_is_suspicious
      )
    );

    IF v_is_suspicious THEN
      BEGIN
        PERFORM public.create_notification_from_template(
          p_recipient_id := v_user_id,
          p_template_key := 'security_login_alert',
          p_variables := jsonb_build_object(
            'device_label', coalesce(p_device_label, 'a new device'),
            'platform', coalesce(p_platform, 'web'),
            'action_url', '/settings/security'
          ),
          p_context_type := 'auth_login_session',
          p_context_id := v_row.id::text
        );
      EXCEPTION WHEN OTHERS THEN
        NULL;
      END;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'session', to_jsonb(v_row),
    'is_suspicious', v_is_suspicious,
    'heartbeat', v_is_refresh
  );
END;
$$;

REVOKE ALL ON FUNCTION public.record_auth_login_session(
  text, text, text, text, text, text, text, jsonb, boolean
) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.record_auth_login_session(
  text, text, text, text, text, text, text, jsonb, boolean
) TO authenticated;

CREATE OR REPLACE FUNCTION public.notify_security_alert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_variables        JSONB;
  v_old_device       TEXT;
  v_new_device       TEXT;
  v_device_label     TEXT;
  v_login_time       TEXT;
  v_is_new_device    BOOLEAN := false;
BEGIN
  -- First profile login write is not a "new device" alert.
  IF OLD.device_info IS NULL THEN
    RETURN NEW;
  END IF;

  v_old_device := COALESCE(
    NULLIF(OLD.device_info->>'device_id', ''),
    NULLIF(OLD.device_info->>'device', ''),
    OLD.device_info::text
  );
  v_new_device := COALESCE(
    NULLIF(NEW.device_info->>'device_id', ''),
    NULLIF(NEW.device_info->>'device', ''),
    NEW.device_info::text
  );

  v_is_new_device := v_old_device IS DISTINCT FROM v_new_device;
  IF NOT v_is_new_device THEN
    RETURN NEW;
  END IF;

  -- Returning known devices (Mac vs phone heartbeats, extra browser origins)
  -- are not a new sign-in.
  IF v_new_device IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.auth_login_sessions s
    WHERE s.user_id = NEW.id
      AND s.device_id = v_new_device
      AND s.created_at < COALESCE(NEW.updated_at, now()) - interval '15 seconds'
  ) THEN
    RETURN NEW;
  END IF;

  v_device_label := COALESCE(
    NULLIF(BTRIM(NEW.device_info->>'device_label'), ''),
    NULLIF(BTRIM(CONCAT_WS(' ', NEW.device_info->>'device', NEW.device_info->>'browser')), ''),
    'a new device'
  );

  v_login_time := TO_CHAR(
    TIMEZONE('Asia/Kolkata', COALESCE(NEW.updated_at, NOW())),
    'DD Mon YYYY, HH12:MI AM'
  ) || ' IST';

  v_variables := jsonb_build_object(
    'user_name', COALESCE(NEW.full_name, NEW.username, 'User'),
    'device_info', v_device_label,
    'login_time', v_login_time,
    'login_ip', COALESCE(NEW.last_login_ip, ''),
    'login_location', COALESCE(NEW.last_login_location->>'city', ''),
    'is_new_device', true,
    'is_new_location', false
  );

  PERFORM create_smart_notification(
    'security_alert',
    NEW.id,
    v_variables,
    'security',
    NEW.id,
    NULL,
    NULL,
    1
  );

  RETURN NEW;
END;
$function$;
