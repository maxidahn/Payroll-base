CREATE TABLE public.holidays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fecha date NOT NULL UNIQUE,
  nombre text NOT NULL,
  descripcion text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.holidays ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can view holidays"
  ON public.holidays FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Admin and HR can insert holidays"
  ON public.holidays FOR INSERT
  TO authenticated
  WITH CHECK (is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin and HR can update holidays"
  ON public.holidays FOR UPDATE
  TO authenticated
  USING (is_admin_or_hr(auth.uid()))
  WITH CHECK (is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin can delete holidays"
  ON public.holidays FOR DELETE
  TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE INDEX idx_holidays_fecha ON public.holidays(fecha);