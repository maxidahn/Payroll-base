DROP POLICY IF EXISTS "Public can upload feedback images" ON storage.objects;
CREATE POLICY "Public can upload feedback images" ON storage.objects FOR INSERT TO anon, authenticated
  WITH CHECK (
    bucket_id = 'feedback_images'
    AND array_length(storage.foldername(name),1) = 1
    AND (storage.foldername(name))[1] IN (SELECT b.id::text FROM public.public_feedback_branches() b)
    AND storage.filename(name) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
  );