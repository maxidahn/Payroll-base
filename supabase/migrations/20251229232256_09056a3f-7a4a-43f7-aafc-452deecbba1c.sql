-- Create storage bucket for employee identification documents
INSERT INTO storage.buckets (id, name, public)
VALUES ('identificaciones', 'identificaciones', false)
ON CONFLICT (id) DO NOTHING;

-- Policy: Admin and HR can view all identification files
CREATE POLICY "Admin and HR can view identification files"
ON storage.objects
FOR SELECT
USING (
  bucket_id = 'identificaciones' 
  AND is_admin_or_hr(auth.uid())
);

-- Policy: Admin and HR can upload identification files
CREATE POLICY "Admin and HR can upload identification files"
ON storage.objects
FOR INSERT
WITH CHECK (
  bucket_id = 'identificaciones' 
  AND is_admin_or_hr(auth.uid())
);

-- Policy: Admin and HR can update identification files
CREATE POLICY "Admin and HR can update identification files"
ON storage.objects
FOR UPDATE
USING (
  bucket_id = 'identificaciones' 
  AND is_admin_or_hr(auth.uid())
)
WITH CHECK (
  bucket_id = 'identificaciones' 
  AND is_admin_or_hr(auth.uid())
);

-- Policy: Admin can delete identification files
CREATE POLICY "Admin can delete identification files"
ON storage.objects
FOR DELETE
USING (
  bucket_id = 'identificaciones' 
  AND has_role(auth.uid(), 'admin'::app_role)
);