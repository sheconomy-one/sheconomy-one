-- Older clients treated a failed profile read as a missing profile and upserted
-- a blank initial profile over the existing row. That wiped the photo, name and
-- username. Keep the stored identity when that payload arrives.

create or replace function public.preserve_profile_identity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_meta jsonb;
  v_email text;
  v_local text;
  v_username text;
  v_avatar text;
  v_name text;
begin
  if (select auth.uid()) is distinct from old.id then
    return new;
  end if;

  if new.username is not distinct from old.username
     and new.avatar_url is not distinct from old.avatar_url
     and new.full_name is not distinct from old.full_name then
    return new;
  end if;

  select u.raw_user_meta_data, u.email
    into v_meta, v_email
    from auth.users u
   where u.id = old.id;

  v_meta := coalesce(v_meta, '{}'::jsonb);
  v_local := coalesce(
    nullif(regexp_replace(split_part(coalesce(v_email, ''), '@', 1), '[^a-zA-Z0-9_]', '', 'g'), ''),
    'user'
  );
  v_username := coalesce(
    nullif(btrim(v_meta ->> 'username'), ''),
    lower(v_local || '_' || left(old.id::text, 8))
  );
  v_avatar := coalesce(v_meta ->> 'avatar_url', '');
  v_name := coalesce(v_meta ->> 'full_name', '');

  if new.username = v_username
     and new.avatar_url = v_avatar
     and new.full_name = v_name
     and (
       new.username is distinct from old.username
       or (new.avatar_url is distinct from old.avatar_url and coalesce(btrim(old.avatar_url), '') <> '')
       or (new.full_name = '' and coalesce(btrim(old.full_name), '') <> '')
     ) then
    new.username := old.username;
    if coalesce(btrim(old.avatar_url), '') <> '' then
      new.avatar_url := old.avatar_url;
    end if;
    if coalesce(btrim(old.full_name), '') <> '' then
      new.full_name := old.full_name;
    end if;
    if coalesce(btrim(old.phone), '') <> '' then
      new.phone := old.phone;
    end if;
    if coalesce(btrim(old.email), '') <> '' then
      new.email := old.email;
    end if;
    return new;
  end if;

  -- An empty string is never a deliberate photo removal; removals write null.
  if new.avatar_url = '' and coalesce(btrim(old.avatar_url), '') <> '' then
    new.avatar_url := old.avatar_url;
  end if;

  return new;
end;
$$;

revoke all on function public.preserve_profile_identity() from public, anon, authenticated;

drop trigger if exists aaa_preserve_profile_identity on public.profiles;
create trigger aaa_preserve_profile_identity
  before update on public.profiles
  for each row
  execute function public.preserve_profile_identity();
