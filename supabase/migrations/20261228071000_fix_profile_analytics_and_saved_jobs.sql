-- get_profile_analytics read posts.likes_count, which does not exist, and
-- get_saved_jobs failed on an ambiguous job_id. Both are SECURITY DEFINER, so
-- they now only answer for the signed-in caller.

create or replace function public.get_profile_analytics(
  p_user_id uuid,
  p_days integer default 90
)
returns table (
  profile_views_count bigint,
  profile_views_last_30_days bigint,
  unique_viewers_count bigint,
  post_impressions_count bigint,
  post_impressions_last_30_days bigint,
  total_engagement bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_since timestamptz := now() - make_interval(days => greatest(coalesce(p_days, 90), 1));
begin
  if auth.uid() is null or auth.uid() <> p_user_id then
    return;
  end if;

  return query
  with own_posts as (
    select p.id
    from public.posts p
    where p.user_id = p_user_id
      and coalesce(p.is_deleted, false) = false
  ),
  profile_stats as (
    select
      count(*) as total_views,
      count(*) filter (where pv.viewed_at >= now() - interval '30 days') as recent_views,
      count(distinct pv.viewer_user_id) as unique_viewers
    from public.profile_views pv
    where pv.profile_user_id = p_user_id
      and pv.viewed_at >= v_since
  ),
  post_stats as (
    select
      count(*) as total_impressions,
      count(*) filter (where pi.viewed_at >= now() - interval '30 days') as recent_impressions
    from public.post_impressions pi
    inner join own_posts op on op.id = pi.post_id
    where pi.viewed_at >= v_since
  )
  select
    ps.total_views::bigint,
    ps.recent_views::bigint,
    ps.unique_viewers::bigint,
    pst.total_impressions::bigint,
    pst.recent_impressions::bigint,
    (
      (select count(*) from public.post_reactions r inner join own_posts op on op.id = r.post_id)
      + (select count(*) from public.comments c inner join own_posts op on op.id = c.post_id
         where coalesce(c.is_deleted, false) = false)
      + (select count(*) from public.reposts rp inner join own_posts op on op.id = rp.post_id)
    )::bigint
  from profile_stats ps
  cross join post_stats pst;
end;
$$;

create or replace function public.get_saved_jobs(user_uuid uuid default auth.uid())
returns table (
  id uuid,
  job_id uuid,
  title text,
  company_name text,
  location text,
  job_type text,
  experience_level text,
  salary_range text,
  description text,
  is_remote boolean,
  is_active boolean,
  created_at timestamp with time zone,
  saved_at timestamp with time zone,
  application_count bigint,
  is_applied boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_user uuid := coalesce(user_uuid, auth.uid());
begin
  if auth.uid() is null or auth.uid() <> v_user then
    return;
  end if;

  return query
  select
    sj.id,
    j.id,
    j.title::text,
    j.company_name::text,
    j.location::text,
    j.job_type::text,
    j.experience_level::text,
    j.salary_range::text,
    j.description::text,
    j.is_remote,
    j.is_active,
    j.created_at::timestamptz,
    sj.created_at::timestamptz,
    (select count(*) from public.job_applications ja where ja.job_id = j.id)::bigint,
    exists (select 1 from public.job_applications ja where ja.job_id = j.id and ja.user_id = v_user)
  from public.saved_jobs sj
  join public.jobs j on sj.job_id = j.id
  where sj.user_id = v_user
  order by sj.created_at desc;
end;
$$;
