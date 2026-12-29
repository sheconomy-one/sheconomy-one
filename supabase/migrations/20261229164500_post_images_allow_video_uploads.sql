-- Community video posts upload into post-images. Direct S3 PUT currently falls
-- back to Supabase Storage, and that bucket only allowed image MIME types, so
-- video posts failed with "Could not upload video".

UPDATE storage.buckets
SET allowed_mime_types = ARRAY[
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/gif',
  'image/webp',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-m4v',
  'video/ogg'
]::text[]
WHERE id = 'post-images';
