-- Remember sent complete-profile reminders permanently, so clearing old
-- notifications does not send the same reminder again.

CREATE TABLE IF NOT EXISTS public.profile_reminder_ledger (
  recipient_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind text NOT NULL,
  context_id uuid NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (kind, recipient_id, context_id)
);

ALTER TABLE public.profile_reminder_ledger ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.profile_reminder_ledger FROM anon, authenticated;

INSERT INTO public.profile_reminder_ledger (recipient_id, kind, context_id, sent_at)
SELECT n.recipient_id, n.type, n.context_id, min(n.created_at)
FROM public.notifications n
JOIN public.profiles p ON p.id = n.recipient_id
WHERE n.type IN ('profile_incomplete', 'shop_profile_incomplete')
  AND n.context_id IS NOT NULL
GROUP BY n.recipient_id, n.type, n.context_id
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.notify_profile_incomplete()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public, pg_temp
AS $function$
DECLARE
    v_missing        TEXT[];
    v_missing_html   TEXT;
    v_variables      JSONB;
    v_field          TEXT;
    v_completion     INTEGER;
    v_total_fields   INTEGER;
    v_filled         INTEGER := 0;
    v_action_url     TEXT;
    v_profile_tip    TEXT;
BEGIN
    IF NEW.is_active IS DISTINCT FROM TRUE THEN
        RETURN NEW;
    END IF;

    IF COALESCE(NEW.is_deleted, FALSE) = TRUE THEN
        RETURN NEW;
    END IF;

    IF COALESCE(NEW.account_status, '') = 'banned' THEN
        RETURN NEW;
    END IF;

    IF NEW.role NOT IN ('V', 'U') THEN
        RETURN NEW;
    END IF;

    IF NEW.role = 'V' THEN
        v_total_fields := 12;
        v_action_url   := 'https://sheconomy.in/profile/' || COALESCE(NULLIF(TRIM(NEW.username), ''), NEW.id::TEXT);
        v_profile_tip  := 'Vendors with complete profiles get up to 3x more visibility in search results and build greater trust with buyers on SHEconomy.';
    ELSE
        v_total_fields := 7;
        v_action_url   := 'https://sheconomy.in/profile/' || COALESCE(NULLIF(TRIM(NEW.username), ''), NEW.id::TEXT);
        v_profile_tip  := 'A complete profile helps sellers on SHEconomy recognise and trust you, giving you a better shopping experience.';
    END IF;

    v_missing := '{}'::TEXT[];

    IF NEW.full_name IS NULL OR TRIM(NEW.full_name) = '' THEN
        v_missing := array_append(v_missing, 'Full name');
    ELSE
        v_filled := v_filled + 1;
    END IF;

    IF NEW.phone IS NULL OR TRIM(NEW.phone) = '' THEN
        v_missing := array_append(v_missing, 'Phone number');
    ELSE
        v_filled := v_filled + 1;
    END IF;

    IF NEW.bio IS NULL OR TRIM(NEW.bio) = '' THEN
        v_missing := array_append(v_missing, 'Bio / About you');
    ELSE
        v_filled := v_filled + 1;
    END IF;

    IF NEW.avatar_url IS NULL OR TRIM(NEW.avatar_url) = '' THEN
        v_missing := array_append(v_missing, 'Profile photo');
    ELSE
        v_filled := v_filled + 1;
    END IF;

    IF NEW.date_of_birth IS NULL THEN
        v_missing := array_append(v_missing, 'Date of birth');
    ELSE
        v_filled := v_filled + 1;
    END IF;

    IF NEW.gender IS NULL THEN
        v_missing := array_append(v_missing, 'Gender');
    ELSE
        v_filled := v_filled + 1;
    END IF;

    IF NEW.location IS NULL OR TRIM(NEW.location) = '' THEN
        v_missing := array_append(v_missing, 'Location (city / state)');
    ELSE
        v_filled := v_filled + 1;
    END IF;

    IF NEW.role = 'V' THEN
        IF NEW.occupation IS NULL OR TRIM(NEW.occupation) = '' THEN
            v_missing := array_append(v_missing, 'Occupation');
        ELSE
            v_filled := v_filled + 1;
        END IF;

        IF NEW.headline IS NULL OR TRIM(NEW.headline) = '' THEN
            v_missing := array_append(v_missing, 'Headline (e.g. "Handmade jewellery maker")');
        ELSE
            v_filled := v_filled + 1;
        END IF;

        IF NEW.website_url IS NULL OR TRIM(NEW.website_url) = '' THEN
            v_missing := array_append(v_missing, 'Website / portfolio URL');
        ELSE
            v_filled := v_filled + 1;
        END IF;

        IF NEW.social_links IS NULL OR NEW.social_links = '{}'::JSONB THEN
            v_missing := array_append(v_missing, 'Social media links');
        ELSE
            v_filled := v_filled + 1;
        END IF;

        IF NEW.interests IS NULL OR array_length(NEW.interests, 1) IS NULL THEN
            v_missing := array_append(v_missing, 'Interests / categories');
        ELSE
            v_filled := v_filled + 1;
        END IF;
    END IF;

    IF array_length(v_missing, 1) IS NULL THEN
        RETURN NEW;
    END IF;

    v_completion := ROUND((v_filled::NUMERIC / v_total_fields::NUMERIC) * 100)::INTEGER;

    v_missing_html := '';
    FOREACH v_field IN ARRAY v_missing LOOP
        v_missing_html := v_missing_html ||
            '
● ' || v_field || '
';
    END LOOP;

    INSERT INTO public.profile_reminder_ledger (recipient_id, kind, context_id)
    VALUES (NEW.id, 'profile_incomplete', NEW.id)
    ON CONFLICT DO NOTHING;
    IF NOT FOUND THEN
        RETURN NEW;
    END IF;

    v_variables := jsonb_build_object(
        'full_name',                     COALESCE(NULLIF(TRIM(NEW.full_name), ''), 'there'),
        'username',                      COALESCE(NULLIF(TRIM(NEW.username), ''), NEW.id::TEXT),
        'profile_id',                    NEW.id,
        'user_role',                     NEW.role,
        'missing_fields',                array_to_string(v_missing, ', '),
        'missing_fields_html',           v_missing_html,
        'missing_field_count',           array_length(v_missing, 1),
        'profile_completion_percentage', v_completion,
        'profile_tip',                   v_profile_tip,
        'action_url',                    v_action_url
    );

    PERFORM create_smart_notification(
        'profile_incomplete'::VARCHAR,
        NEW.id,
        v_variables,
        'profile'::VARCHAR,
        NEW.id,
        NULL::VARCHAR,
        NULL::UUID,
        NULL::INTEGER,
        NULL::TIMESTAMPTZ,
        'trigger'::VARCHAR
    );

    RETURN NEW;

EXCEPTION WHEN OTHERS THEN
    RAISE WARNING '[notify_profile_incomplete] %: %', SQLERRM, SQLSTATE;
    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.notify_shop_profile_incomplete()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public, pg_temp
AS $function$
DECLARE
    v_vendor         RECORD;
    v_missing        TEXT[];
    v_missing_html   TEXT;
    v_variables      JSONB;
    v_field          TEXT;
    v_meta_seo_title TEXT;
    v_meta_seo_desc  TEXT;
BEGIN
    IF NEW.is_active IS DISTINCT FROM TRUE THEN
        RETURN NEW;
    END IF;

    SELECT p.id, p.full_name
    INTO v_vendor
    FROM profiles p
    WHERE p.id = NEW.user_id AND p.role = 'V';

    IF NOT FOUND THEN
        RETURN NEW;
    END IF;

    v_missing := ARRAY[]::TEXT[];

    IF NEW.shop_description IS NULL OR TRIM(NEW.shop_description) = '' THEN
        v_missing := array_append(v_missing, 'Shop description');
    END IF;

    IF NEW.logo_url IS NULL OR TRIM(NEW.logo_url) = '' THEN
        v_missing := array_append(v_missing, 'Shop logo');
    END IF;

    IF NEW.website_url IS NULL OR TRIM(NEW.website_url) = '' THEN
        v_missing := array_append(v_missing, 'Website URL');
    END IF;

    IF NEW.shop_phone_number IS NULL OR TRIM(NEW.shop_phone_number) = '' THEN
        v_missing := array_append(v_missing, 'Phone number');
    END IF;

    IF NEW.shop_email IS NULL OR TRIM(NEW.shop_email) = '' THEN
        v_missing := array_append(v_missing, 'Shop email');
    END IF;

    IF NEW.shop_address_id IS NULL THEN
        v_missing := array_append(v_missing, 'Shop address');
    END IF;

    IF NEW.shop_categories IS NULL
       OR NEW.shop_categories::JSONB = '[]'::JSONB
    THEN
        v_missing := array_append(v_missing, 'Shop categories');
    END IF;

    IF NEW.shop_hours IS NULL
       OR NEW.shop_hours::JSONB = '{}'::JSONB
    THEN
        v_missing := array_append(v_missing, 'Shop hours');
    END IF;

    IF NEW.social_links IS NULL
       OR NEW.social_links::JSONB = '{}'::JSONB
    THEN
        v_missing := array_append(v_missing, 'Social links');
    END IF;

    v_meta_seo_title := NEW.shop_metadata->>'seo_title';
    v_meta_seo_desc  := NEW.shop_metadata->>'seo_description';

    IF v_meta_seo_title IS NULL OR TRIM(v_meta_seo_title) = ''
       OR v_meta_seo_title = NEW.shop_name
    THEN
        v_missing := array_append(v_missing, 'SEO title (custom)');
    END IF;

    IF v_meta_seo_desc IS NULL OR TRIM(v_meta_seo_desc) = '' THEN
        v_missing := array_append(v_missing, 'SEO description');
    END IF;

    IF array_length(v_missing, 1) IS NULL THEN
        RETURN NEW;
    END IF;

    v_missing_html := '';
    FOREACH v_field IN ARRAY v_missing LOOP
        v_missing_html := v_missing_html
            || '<span style="display:block;padding:3px 0;">&#9679;&nbsp;' || v_field || '</span>';
    END LOOP;

    INSERT INTO public.profile_reminder_ledger (recipient_id, kind, context_id)
    VALUES (NEW.user_id, 'shop_profile_incomplete', NEW.id)
    ON CONFLICT DO NOTHING;
    IF NOT FOUND THEN
        RETURN NEW;
    END IF;

    v_variables := jsonb_build_object(
        'vendor_name',         COALESCE(v_vendor.full_name, 'Vendor'),
        'shop_name',           NEW.shop_name,
        'shop_id',             NEW.id,
        'missing_fields',      array_to_string(v_missing, ', '),
        'missing_fields_html', v_missing_html,
        'missing_field_count', array_length(v_missing, 1)
    );

    PERFORM create_smart_notification(
        'shop_profile_incomplete'::VARCHAR,
        NEW.user_id,
        v_variables,
        'shop'::VARCHAR,
        NEW.id,
        NULL::VARCHAR,
        NULL::UUID,
        NULL::INTEGER,
        NULL::TIMESTAMPTZ,
        'trigger'::VARCHAR
    );

    RETURN NEW;

EXCEPTION WHEN OTHERS THEN
    RAISE WARNING '[notify_shop_profile_incomplete] %: %', SQLERRM, SQLSTATE;
    RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.notify_profile_incomplete() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_shop_profile_incomplete() FROM PUBLIC, anon, authenticated;
