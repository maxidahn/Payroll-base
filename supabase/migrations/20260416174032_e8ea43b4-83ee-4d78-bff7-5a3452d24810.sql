-- Add column for signed contract path
ALTER TABLE public.employees
ADD COLUMN IF NOT EXISTS contrato_firmado_url TEXT NULL;

-- Create private bucket for signed contracts
INSERT INTO storage.buckets (id, name, public)
VALUES ('contratos_firmados', 'contratos_firmados', false)
ON CONFLICT (id) DO NOTHING;

-- RLS policies for contratos_firmados bucket
CREATE POLICY "Admin HR can view contratos_firmados"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'contratos_firmados' AND public.is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin HR can insert contratos_firmados"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'contratos_firmados' AND public.is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin HR can update contratos_firmados"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'contratos_firmados' AND public.is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin HR can delete contratos_firmados"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'contratos_firmados' AND public.is_admin_or_hr(auth.uid()));

-- Employee can view their own signed contract (folder = their employee id)
CREATE POLICY "Employees can view own contrato_firmado"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'contratos_firmados'
  AND (storage.foldername(name))[1] IN (
    SELECT id::text FROM public.employees WHERE auth_user_id = auth.uid()
  )
);