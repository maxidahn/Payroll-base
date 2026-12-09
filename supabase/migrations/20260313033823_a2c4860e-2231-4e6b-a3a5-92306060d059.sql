
CREATE TABLE public.suspicious_attendance_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  sucursal_id uuid NOT NULL REFERENCES public.sucursales(id) ON DELETE CASCADE,
  latitude numeric NOT NULL,
  longitude numeric NOT NULL,
  distance_meters integer NOT NULL,
  max_distance_meters integer NOT NULL,
  attempted_type text NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.suspicious_attendance_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admin and HR can view suspicious logs"
  ON public.suspicious_attendance_logs
  FOR SELECT
  TO authenticated
  USING (is_admin_or_hr(auth.uid()));

CREATE POLICY "Anyone authenticated can insert suspicious logs"
  ON public.suspicious_attendance_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

CREATE POLICY "Admin can delete suspicious logs"
  ON public.suspicious_attendance_logs
  FOR DELETE
  TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));
