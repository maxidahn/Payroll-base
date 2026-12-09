CREATE TABLE public.portal_popups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo text NOT NULL,
  emoji text NOT NULL DEFAULT '📢',
  mensaje text NOT NULL,
  fecha_inicio date NOT NULL,
  fecha_fin date NOT NULL,
  activo boolean NOT NULL DEFAULT true,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT portal_popups_fecha_chk CHECK (fecha_fin >= fecha_inicio)
);

ALTER TABLE public.portal_popups ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can view active popups in range"
  ON public.portal_popups FOR SELECT
  TO authenticated
  USING (activo = true AND CURRENT_DATE BETWEEN fecha_inicio AND fecha_fin);

CREATE POLICY "Admin and HR can view all popups"
  ON public.portal_popups FOR SELECT
  TO authenticated
  USING (is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin and HR can insert popups"
  ON public.portal_popups FOR INSERT
  TO authenticated
  WITH CHECK (is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin and HR can update popups"
  ON public.portal_popups FOR UPDATE
  TO authenticated
  USING (is_admin_or_hr(auth.uid()))
  WITH CHECK (is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin can delete popups"
  ON public.portal_popups FOR DELETE
  TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER update_portal_popups_updated_at
  BEFORE UPDATE ON public.portal_popups
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX idx_portal_popups_active_dates ON public.portal_popups(activo, fecha_inicio, fecha_fin);