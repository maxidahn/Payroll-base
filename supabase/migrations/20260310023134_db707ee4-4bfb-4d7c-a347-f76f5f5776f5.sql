
-- Add avatar_url column to employees
ALTER TABLE public.employees ADD COLUMN IF NOT EXISTS avatar_url text;

-- Create storage bucket for employee avatars
INSERT INTO storage.buckets (id, name, public)
VALUES ('employee_avatars', 'employee_avatars', true)
ON CONFLICT (id) DO NOTHING;

-- RLS: Employees can upload their own avatar
CREATE POLICY "Employees can upload own avatar"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'employee_avatars' AND
  (storage.foldername(name))[1] = auth.uid()::text
);

-- RLS: Employees can update their own avatar
CREATE POLICY "Employees can update own avatar"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'employee_avatars' AND
  (storage.foldername(name))[1] = auth.uid()::text
);

-- RLS: Employees can delete their own avatar
CREATE POLICY "Employees can delete own avatar"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'employee_avatars' AND
  (storage.foldername(name))[1] = auth.uid()::text
);

-- RLS: Anyone authenticated can view avatars
CREATE POLICY "Anyone can view avatars"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'employee_avatars');
