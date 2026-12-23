-- Jobs search joined a non-existent public.users table, so the Jobs tab
-- failed with a PostgREST 404. Security login alerts also printed raw
-- timestamps and "Unknown device" because the profile trigger looked for
-- the wrong JSON keys and treated every device_info rewrite as a new device.

CREATE OR REPLACE FUNCTION public.search_jobs(
  search_query text DEFAULT ''::text,
  job_location text DEFAULT ''::text,
  job_type_filter text DEFAULT ''::text,
  experience_filter text DEFAULT ''::text,
  is_remote_filter boolean DEFAULT NULL::boolean,
  limit_count integer DEFAULT 20,
  offset_count integer DEFAULT 0
)
RETURNS TABLE(
  id uuid,
  title text,
  company_name text,
  location text,
  job_type text,
  experience_level text,
  salary_range text,
  description text,
  requirements text,
  benefits text,
  company_logo text,
  is_remote boolean,
  is_active boolean,
  posted_by uuid,
  created_at timestamp with time zone,
  updated_at timestamp with time zone,
  expires_at timestamp with time zone,
  poster_name text,
  poster_avatar text,
  application_count bigint,
  is_applied boolean,
  is_saved boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
  RETURN QUERY
  SELECT
    j.id,
    j.title::text,
    j.company_name::text,
    j.location::text,
    j.job_type::text,
    j.experience_level::text,
    j.salary_range::text,
    j.description::text,
    j.requirements::text,
    j.benefits::text,
    j.company_logo::text,
    j.is_remote,
    j.is_active,
    j.posted_by,
    j.created_at,
    j.updated_at,
    j.expires_at,
    p.full_name::text AS poster_name,
    p.avatar_url::text AS poster_avatar,
    COALESCE(app_counts.count, 0) AS application_count,
    CASE WHEN user_apps.job_id IS NOT NULL THEN true ELSE false END AS is_applied,
    CASE WHEN user_saves.job_id IS NOT NULL THEN true ELSE false END AS is_saved
  FROM jobs j
  LEFT JOIN profiles p ON j.posted_by = p.id
  LEFT JOIN (
    SELECT job_id, COUNT(*) AS count
    FROM job_applications
    GROUP BY job_id
  ) app_counts ON j.id = app_counts.job_id
  LEFT JOIN job_applications user_apps
    ON j.id = user_apps.job_id AND user_apps.user_id = auth.uid()
  LEFT JOIN saved_jobs user_saves
    ON j.id = user_saves.job_id AND user_saves.user_id = auth.uid()
  WHERE
    j.is_active = true
    AND (j.expires_at IS NULL OR j.expires_at > NOW())
    AND (
      search_query = ''
      OR j.title ILIKE '%' || search_query || '%'
      OR j.company_name ILIKE '%' || search_query || '%'
      OR j.description ILIKE '%' || search_query || '%'
    )
    AND (job_location = '' OR j.location ILIKE '%' || job_location || '%')
    AND (job_type_filter = '' OR j.job_type = job_type_filter)
    AND (experience_filter = '' OR j.experience_level = experience_filter)
    AND (is_remote_filter IS NULL OR j.is_remote = is_remote_filter)
  ORDER BY j.created_at DESC
  LIMIT limit_count
  OFFSET offset_count;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.search_jobs(text, text, text, text, boolean, integer, integer)
  TO anon, authenticated;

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

UPDATE public.notification_templates
SET
  title_template = 'New sign-in to your account',
  message_template = 'We noticed a sign-in from {{device_info}} at {{login_time}}. If this wasn''t you, review your sessions.',
  push_title_template = 'New sign-in',
  push_body_template = '{{device_info}} just signed in to your account'
WHERE template_key = 'security_alert';

NOTIFY pgrst, 'reload schema';
