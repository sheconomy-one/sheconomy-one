-- Discount poster uploads fall back to Supabase Storage when the S3 PUT is
-- unavailable. The bucket already exists for CDN delivery; owners need to
-- write objects under `{userId}/…` to match the media-upload-url path check.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'Promotion&Discount',
  'Promotion&Discount',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS promotion_discount_select_own ON storage.objects;
CREATE POLICY promotion_discount_select_own
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'Promotion&Discount'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

DROP POLICY IF EXISTS promotion_discount_insert_own ON storage.objects;
CREATE POLICY promotion_discount_insert_own
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'Promotion&Discount'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

DROP POLICY IF EXISTS promotion_discount_update_own ON storage.objects;
CREATE POLICY promotion_discount_update_own
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'Promotion&Discount'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  )
  WITH CHECK (
    bucket_id = 'Promotion&Discount'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

DROP POLICY IF EXISTS promotion_discount_delete_own ON storage.objects;
CREATE POLICY promotion_discount_delete_own
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'Promotion&Discount'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );
