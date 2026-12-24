-- Human verification completes for a live person of either detected gender.
-- profiles.gender stays the female flag: true unlocks the full app, false keeps
-- Commerce, Classes, and Co-Work. A male read used to fail the session, so the
-- member stayed on "Verification didn't meet the required confidence" and the
-- profile was never marked verified.

create or replace function public.complete_gender_verification_session(
  p_session_id uuid,
  p_detected_blinks integer,
  p_liveness_score numeric,
  p_gender_detected boolean,
  p_gender_confidence numeric,
  p_client_metrics jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_session public.gender_verification_sessions%rowtype;
  v_is_female boolean := coalesce(p_gender_detected, false);
  v_live boolean := false;
  v_min_liveness_score constant numeric := 0.7;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  select *
  into v_session
  from public.gender_verification_sessions
  where id = p_session_id
    and user_id = v_user_id
  for update;

  if not found then
    return jsonb_build_object('success', false, 'message', 'Verification session not found.');
  end if;

  if v_session.status <> 'pending' then
    return jsonb_build_object('success', false, 'message', 'Verification session is no longer active.');
  end if;

  if v_session.expires_at < now() then
    update public.gender_verification_sessions
    set status = 'expired', failure_reason = 'Session expired'
    where id = p_session_id;

    return jsonb_build_object('success', false, 'message', 'Verification session expired. Please try again.');
  end if;

  v_live :=
    p_detected_blinks >= v_session.required_blinks
    and coalesce(p_liveness_score, 0) >= v_min_liveness_score;

  update public.gender_verification_sessions
  set
    detected_blinks = p_detected_blinks,
    liveness_score = p_liveness_score,
    gender_detected = v_is_female,
    gender_confidence = p_gender_confidence,
    client_metrics = p_client_metrics,
    status = case when v_live then 'verified' else 'failed' end,
    failure_reason = case
      when v_live then null
      when p_detected_blinks < v_session.required_blinks then 'natural_blinks_incomplete'
      when coalesce(p_liveness_score, 0) < v_min_liveness_score then 'liveness_failed'
      else 'verification_incomplete'
    end,
    verified_at = case when v_live then now() else null end
  where id = p_session_id;

  update public.profiles
  set
    gender = case when v_live then v_is_female else gender end,
    is_verified = case when v_live then true else is_verified end,
    gender_verification_method = case
      when v_live then 'face_liveness'
      else gender_verification_method
    end,
    gender_verified_at = case when v_live then now() else gender_verified_at end,
    last_verification_attempt = now()
  where id = v_user_id;

  if v_live then
    return jsonb_build_object(
      'success', true,
      'verified', true,
      'gender_detected', v_is_female,
      'full_access', v_is_female,
      'message', case
        when v_is_female then 'Human verification completed successfully.'
        else 'Human verification completed. Commerce, Classes, and Co-Work stay available.'
      end
    );
  end if;

  return jsonb_build_object(
    'success', false,
    'verified', false,
    'gender_detected', v_is_female,
    'full_access', false,
    'message', 'Verification did not confirm a live person. Please try again.'
  );
end;
$$;

create or replace function public.complete_gender_verification_handoff(
  p_token text,
  p_session_id uuid,
  p_detected_blinks integer,
  p_liveness_score numeric,
  p_gender_detected boolean,
  p_gender_confidence numeric,
  p_client_metrics jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_hash text;
  v_handoff public.gender_verification_handoffs%rowtype;
  v_session public.gender_verification_sessions%rowtype;
  v_is_female boolean := coalesce(p_gender_detected, false);
  v_live boolean := false;
  v_min_liveness_score constant numeric := 0.7;
  v_reason text;
begin
  if p_token is null or length(trim(p_token)) < 16 then
    return jsonb_build_object('success', false, 'message', 'Verification link is invalid');
  end if;

  v_hash := encode(extensions.digest(convert_to(trim(p_token), 'utf8'), 'sha256'), 'hex');

  select *
  into v_handoff
  from public.gender_verification_handoffs
  where token_hash = v_hash
  for update;

  if not found then
    return jsonb_build_object('success', false, 'message', 'Verification link is invalid');
  end if;

  if v_handoff.expires_at < now() or v_handoff.status = 'expired' then
    update public.gender_verification_handoffs
    set status = 'expired'
    where id = v_handoff.id;
    return jsonb_build_object('success', false, 'message', 'Verification link expired');
  end if;

  if v_handoff.status = 'verified' then
    return jsonb_build_object('success', false, 'message', 'Verification already completed');
  end if;

  select *
  into v_session
  from public.gender_verification_sessions
  where id = p_session_id
    and user_id = v_handoff.user_id
  for update;

  if not found then
    return jsonb_build_object('success', false, 'message', 'Verification session not found.');
  end if;

  if v_session.status <> 'pending' then
    return jsonb_build_object('success', false, 'message', 'Verification session is no longer active.');
  end if;

  if v_session.expires_at < now() then
    update public.gender_verification_sessions
    set status = 'expired', failure_reason = 'Session expired'
    where id = p_session_id;
    return jsonb_build_object('success', false, 'message', 'Verification session expired. Please try again.');
  end if;

  v_live :=
    p_detected_blinks >= v_session.required_blinks
    and coalesce(p_liveness_score, 0) >= v_min_liveness_score;

  v_reason := case
    when v_live then null
    when p_detected_blinks < v_session.required_blinks then 'natural_blinks_incomplete'
    when coalesce(p_liveness_score, 0) < v_min_liveness_score then 'liveness_failed'
    else 'verification_incomplete'
  end;

  update public.gender_verification_sessions
  set
    detected_blinks = p_detected_blinks,
    liveness_score = p_liveness_score,
    gender_detected = v_is_female,
    gender_confidence = p_gender_confidence,
    client_metrics = p_client_metrics,
    status = case when v_live then 'verified' else 'failed' end,
    failure_reason = v_reason,
    verified_at = case when v_live then now() else null end
  where id = p_session_id;

  update public.profiles
  set
    gender = case when v_live then v_is_female else gender end,
    is_verified = case when v_live then true else is_verified end,
    gender_verification_method = case
      when v_live then 'face_liveness'
      else gender_verification_method
    end,
    gender_verified_at = case when v_live then now() else gender_verified_at end,
    last_verification_attempt = now()
  where id = v_handoff.user_id;

  update public.gender_verification_handoffs
  set
    status = case when v_live then 'verified' else 'opened' end,
    failure_reason = v_reason,
    verified_at = case when v_live then now() else null end,
    session_id = p_session_id
  where id = v_handoff.id;

  if v_live then
    return jsonb_build_object(
      'success', true,
      'verified', true,
      'gender_detected', v_is_female,
      'full_access', v_is_female,
      'message', case
        when v_is_female then 'Human verification completed successfully.'
        else 'Human verification completed. Commerce, Classes, and Co-Work stay available.'
      end
    );
  end if;

  return jsonb_build_object(
    'success', false,
    'verified', false,
    'gender_detected', v_is_female,
    'full_access', false,
    'message', 'Verification did not confirm a live person. Please try again.'
  );
end;
$$;

create or replace function public.poll_gender_verification_handoff(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_row public.gender_verification_handoffs%rowtype;
  v_gender boolean;
  v_verified boolean;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  select *
  into v_row
  from public.gender_verification_handoffs
  where id = p_id
    and user_id = v_user_id
  for update;

  if not found then
    return jsonb_build_object('status', 'missing');
  end if;

  if v_row.status in ('pending', 'opened') and v_row.expires_at < now() then
    update public.gender_verification_handoffs
    set status = 'expired'
    where id = p_id;
    v_row.status := 'expired';
  end if;

  select gender, is_verified
  into v_gender, v_verified
  from public.profiles
  where id = v_user_id;

  return jsonb_build_object(
    'status', v_row.status,
    'failure_reason', v_row.failure_reason,
    'gender_detected', v_gender,
    'is_verified', coalesce(v_verified, false)
  );
end;
$$;

grant execute on function public.complete_gender_verification_session(uuid, integer, numeric, boolean, numeric, jsonb) to anon, authenticated, service_role;
grant execute on function public.complete_gender_verification_handoff(text, uuid, integer, numeric, boolean, numeric, jsonb) to anon, authenticated, service_role;
grant execute on function public.poll_gender_verification_handoff(uuid) to anon, authenticated, service_role;
