-- profiles.full_name is varchar(100); search_jobs returns text columns.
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

NOTIFY pgrst, 'reload schema';
