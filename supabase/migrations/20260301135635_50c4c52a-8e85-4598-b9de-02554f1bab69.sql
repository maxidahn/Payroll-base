
-- 1. Add auth_user_id to employees to link with auth.users
ALTER TABLE public.employees ADD COLUMN IF NOT EXISTS auth_user_id uuid UNIQUE;

-- 2. Employee requests table (vacations, advances, justified absences)
CREATE TABLE public.employee_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('vacation', 'advance', 'justified_absence')),
  status text NOT NULL DEFAULT 'pendiente' CHECK (status IN ('pendiente', 'aprobado', 'rechazado')),
  details jsonb DEFAULT '{}'::jsonb,
  file_url text,
  reviewed_by uuid,
  reviewed_at timestamptz,
  reject_reason text,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.employee_requests ENABLE ROW LEVEL SECURITY;

-- Employees can see only their own requests
CREATE POLICY "Employees can view own requests"
  ON public.employee_requests FOR SELECT
  USING (
    employee_id IN (SELECT id FROM public.employees WHERE auth_user_id = auth.uid())
    OR is_admin_or_hr(auth.uid())
  );

-- Employees can create their own requests
CREATE POLICY "Employees can create own requests"
  ON public.employee_requests FOR INSERT
  WITH CHECK (
    employee_id IN (SELECT id FROM public.employees WHERE auth_user_id = auth.uid())
    OR is_admin_or_hr(auth.uid())
  );

-- Only admin/hr can update requests (approve/reject)
CREATE POLICY "Admin and HR can update requests"
  ON public.employee_requests FOR UPDATE
  USING (is_admin_or_hr(auth.uid()));

-- Admin can delete requests
CREATE POLICY "Admin can delete requests"
  ON public.employee_requests FOR DELETE
  USING (has_role(auth.uid(), 'admin'::app_role));

-- 3. Company documents table (PDFs: manuales, reglas)
CREATE TABLE public.company_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  type text NOT NULL CHECK (type IN ('manual_convivencia', 'reglas_sucursal')),
  file_url text NOT NULL,
  created_by uuid,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE public.company_documents ENABLE ROW LEVEL SECURITY;

-- All authenticated users can view documents
CREATE POLICY "Authenticated users can view documents"
  ON public.company_documents FOR SELECT
  USING (auth.uid() IS NOT NULL);

-- Only admin can manage documents
CREATE POLICY "Admin can insert documents"
  ON public.company_documents FOR INSERT
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admin can update documents"
  ON public.company_documents FOR UPDATE
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admin can delete documents"
  ON public.company_documents FOR DELETE
  USING (has_role(auth.uid(), 'admin'::app_role));

-- 4. Company announcements table (portada for employees)
CREATE TABLE public.company_announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text,
  content text,
  image_url text,
  active boolean DEFAULT true,
  created_by uuid,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE public.company_announcements ENABLE ROW LEVEL SECURITY;

-- All authenticated users can view active announcements
CREATE POLICY "Authenticated users can view announcements"
  ON public.company_announcements FOR SELECT
  USING (auth.uid() IS NOT NULL);

-- Only admin can manage announcements
CREATE POLICY "Admin can insert announcements"
  ON public.company_announcements FOR INSERT
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admin can update announcements"
  ON public.company_announcements FOR UPDATE
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admin can delete announcements"
  ON public.company_announcements FOR DELETE
  USING (has_role(auth.uid(), 'admin'::app_role));

-- 5. Add RLS policy for employees so employees can view ONLY their own record
CREATE POLICY "Employees can view own record"
  ON public.employees FOR SELECT
  USING (
    auth_user_id = auth.uid()
    OR is_admin_or_hr(auth.uid())
  );

-- Drop the old admin/hr-only select policy and replace
DROP POLICY IF EXISTS "Admin and HR can view all employees" ON public.employees;

-- 6. Allow employees to update their own record (limited fields enforced in app)
CREATE POLICY "Employees can update own record"
  ON public.employees FOR UPDATE
  USING (auth_user_id = auth.uid())
  WITH CHECK (auth_user_id = auth.uid());

-- 7. Allow employees to view their own payroll records
CREATE POLICY "Employees can view own payroll"
  ON public.payroll FOR SELECT
  USING (
    employee_id IN (SELECT id FROM public.employees WHERE auth_user_id = auth.uid())
  );

-- 8. Storage bucket for absence documents
INSERT INTO storage.buckets (id, name, public) VALUES ('absence_documents', 'absence_documents', false)
ON CONFLICT (id) DO NOTHING;

-- Storage policies for absence_documents
CREATE POLICY "Employees can upload absence docs"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'absence_documents'
    AND auth.uid() IS NOT NULL
  );

CREATE POLICY "Employees can view own absence docs"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'absence_documents'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR is_admin_or_hr(auth.uid())
    )
  );

-- 9. Storage bucket for company documents
INSERT INTO storage.buckets (id, name, public) VALUES ('company_documents', 'company_documents', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Authenticated can view company docs"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'company_documents'
    AND auth.uid() IS NOT NULL
  );

CREATE POLICY "Admin can upload company docs"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'company_documents'
    AND has_role(auth.uid(), 'admin'::app_role)
  );

CREATE POLICY "Admin can delete company docs"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'company_documents'
    AND has_role(auth.uid(), 'admin'::app_role)
  );

-- 10. Storage bucket for announcement images
INSERT INTO storage.buckets (id, name, public) VALUES ('announcement_images', 'announcement_images', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Admin can upload announcement images"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'announcement_images'
    AND has_role(auth.uid(), 'admin'::app_role)
  );

CREATE POLICY "Anyone can view announcement images"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'announcement_images');

CREATE POLICY "Admin can delete announcement images"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'announcement_images'
    AND has_role(auth.uid(), 'admin'::app_role)
  );
