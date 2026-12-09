ALTER TABLE public.calendar_events ADD COLUMN sucursales text[];
UPDATE public.calendar_events SET sucursales = ARRAY[sucursal] WHERE sucursal IS NOT NULL;
COMMENT ON COLUMN public.calendar_events.sucursales IS 'Selected branches for the event series; NULL means all branches.';
COMMENT ON COLUMN public.calendar_events.sucursal IS 'DEPRECATED: replaced by sucursales; retained for compatibility with older clients.';
ALTER POLICY "Leaders read calendar" ON public.calendar_events USING (EXISTS (SELECT 1 FROM public.employees e WHERE e.auth_user_id = auth.uid() AND e.activo = true AND e.es_lider_sucursal = true AND ((calendar_events.sucursales IS NULL AND (calendar_events.sucursal IS NULL OR calendar_events.sucursal = e.sucursal)) OR e.sucursal = ANY(calendar_events.sucursales))));