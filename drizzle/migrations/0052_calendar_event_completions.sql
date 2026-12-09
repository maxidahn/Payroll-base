CREATE TABLE public.calendar_event_completions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.calendar_events(id) ON DELETE CASCADE,
  fecha_evento date NOT NULL,
  completado_por uuid NOT NULL DEFAULT auth.uid(),
  completado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, fecha_evento)
);
GRANT SELECT, INSERT, DELETE ON public.calendar_event_completions TO authenticated;
GRANT ALL ON public.calendar_event_completions TO service_role;
ALTER TABLE public.calendar_event_completions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage completions" ON public.calendar_event_completions FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Leaders read completions" ON public.calendar_event_completions FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.calendar_events ce WHERE ce.id = event_id));
CREATE POLICY "Leaders complete events" ON public.calendar_event_completions FOR INSERT TO authenticated
  WITH CHECK (completado_por = auth.uid() AND EXISTS (SELECT 1 FROM public.calendar_events ce WHERE ce.id = event_id)
    AND EXISTS (SELECT 1 FROM public.employees e WHERE e.auth_user_id = auth.uid() AND e.activo AND e.es_lider_sucursal));