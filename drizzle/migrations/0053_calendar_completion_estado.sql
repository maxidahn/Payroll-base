ALTER TABLE public.calendar_event_completions ADD COLUMN estado text NOT NULL DEFAULT 'realizado';
ALTER TABLE public.calendar_event_completions ADD CONSTRAINT calendar_completion_estado_check CHECK (estado IN ('coordinado','realizado','no_realizado'));
GRANT UPDATE ON public.calendar_event_completions TO authenticated;
CREATE POLICY "Leaders update event status" ON public.calendar_event_completions FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.calendar_events ce WHERE ce.id = event_id)
    AND EXISTS (SELECT 1 FROM public.employees e WHERE e.auth_user_id = auth.uid() AND e.activo AND e.es_lider_sucursal))
  WITH CHECK (completado_por = auth.uid() AND EXISTS (SELECT 1 FROM public.calendar_events ce WHERE ce.id = event_id));
CREATE POLICY "Leaders reset event status" ON public.calendar_event_completions FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.calendar_events ce WHERE ce.id = event_id)
    AND EXISTS (SELECT 1 FROM public.employees e WHERE e.auth_user_id = auth.uid() AND e.activo AND e.es_lider_sucursal));