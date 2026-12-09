-- Create storage bucket for settlement documents
INSERT INTO storage.buckets (id, name, public)
VALUES ('liquidaciones', 'liquidaciones', false);

-- Allow authenticated admin/hr users to upload and read settlement documents
CREATE POLICY "Admin and HR can upload liquidaciones files"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'liquidaciones' AND
  is_admin_or_hr(auth.uid())
);

CREATE POLICY "Admin and HR can view liquidaciones files"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'liquidaciones' AND
  is_admin_or_hr(auth.uid())
);

CREATE POLICY "Admin can delete liquidaciones files"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'liquidaciones' AND
  has_role(auth.uid(), 'admin')
);

-- Add PDF URL column to liquidaciones table
ALTER TABLE public.liquidaciones
ADD COLUMN pdf_url TEXT;