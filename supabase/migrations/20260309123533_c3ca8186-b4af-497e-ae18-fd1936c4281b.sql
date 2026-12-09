
-- Add geolocation columns to sucursales
ALTER TABLE public.sucursales
  ADD COLUMN IF NOT EXISTS latitud numeric,
  ADD COLUMN IF NOT EXISTS longitud numeric,
  ADD COLUMN IF NOT EXISTS qr_code text UNIQUE DEFAULT gen_random_uuid()::text,
  ADD COLUMN IF NOT EXISTS radio_metros integer DEFAULT 150;

-- Create attendance_records table
CREATE TABLE public.attendance_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  sucursal_id uuid NOT NULL REFERENCES public.sucursales(id),
  type text NOT NULL, -- 'entrada' or 'salida'
  recorded_at timestamptz NOT NULL DEFAULT now(),
  latitude numeric,
  longitude numeric,
  distance_meters numeric,
  verified boolean NOT NULL DEFAULT false,
  created_at timestamptz DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;

-- Employees can view their own attendance
CREATE POLICY "Employees can view own attendance"
  ON public.attendance_records FOR SELECT
  TO public
  USING (
    employee_id IN (SELECT id FROM employees WHERE auth_user_id = auth.uid())
    OR is_admin_or_hr(auth.uid())
  );

-- Employees can insert their own attendance
CREATE POLICY "Employees can insert own attendance"
  ON public.attendance_records FOR INSERT
  TO authenticated
  WITH CHECK (
    employee_id IN (SELECT id FROM employees WHERE auth_user_id = auth.uid())
  );

-- Admin/HR can insert attendance (manual corrections)
CREATE POLICY "Admin HR can insert attendance"
  ON public.attendance_records FOR INSERT
  TO authenticated
  WITH CHECK (is_admin_or_hr(auth.uid()));

-- Admin/HR can update attendance
CREATE POLICY "Admin HR can update attendance"
  ON public.attendance_records FOR UPDATE
  TO authenticated
  USING (is_admin_or_hr(auth.uid()));

-- Admin can delete attendance
CREATE POLICY "Admin can delete attendance"
  ON public.attendance_records FOR DELETE
  TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));

-- Employees can read sucursales (for geo validation)
CREATE POLICY "Employees can view sucursales"
  ON public.sucursales FOR SELECT
  TO authenticated
  USING (true);
