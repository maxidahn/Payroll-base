-- Allow employees to upload their own identification files
CREATE POLICY "Employees can upload own identification files"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'identificaciones' AND
  (storage.foldername(name))[1] IN (
    SELECT e.id::text FROM public.employees e WHERE e.auth_user_id = auth.uid()
  )
);

-- Allow employees to view their own identification files
CREATE POLICY "Employees can view own identification files"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'identificaciones' AND
  (storage.foldername(name))[1] IN (
    SELECT e.id::text FROM public.employees e WHERE e.auth_user_id = auth.uid()
  )
);

-- Allow employees to update their own identification files
CREATE POLICY "Employees can update own identification files"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'identificaciones' AND
  (storage.foldername(name))[1] IN (
    SELECT e.id::text FROM public.employees e WHERE e.auth_user_id = auth.uid()
  )
)
WITH CHECK (
  bucket_id = 'identificaciones' AND
  (storage.foldername(name))[1] IN (
    SELECT e.id::text FROM public.employees e WHERE e.auth_user_id = auth.uid()
  )
);