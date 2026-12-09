CREATE TABLE public.calendar_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo text NOT NULL,
  descripcion text,
  fecha date NOT NULL,
  hora time,
  recurrencia text NOT NULL DEFAULT 'ninguna' CHECK (recurrencia IN ('ninguna','diaria','semanal','quincenal','mensual','semestral','anual')),
  fecha_fin_recurrencia date,
  sucursal text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.calendar_events TO authenticated;
GRANT ALL ON public.calendar_events TO service_role;
ALTER TABLE public.calendar_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage calendar" ON public.calendar_events FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Leaders read calendar" ON public.calendar_events FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.employees e WHERE e.auth_user_id = auth.uid() AND e.activo = true AND e.es_lider_sucursal = true AND (calendar_events.sucursal IS NULL OR calendar_events.sucursal = e.sucursal)));
CREATE TRIGGER trg_calendar_events_updated BEFORE UPDATE ON public.calendar_events FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();