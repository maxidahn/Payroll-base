ALTER TABLE public.calendar_events ADD COLUMN provider_id uuid REFERENCES public.service_providers(id) ON DELETE SET NULL;
COMMENT ON COLUMN public.calendar_events.provider_id IS 'Optional Agenda Proveedores contact associated with the entire event series.';
CREATE INDEX calendar_events_provider_id_idx ON public.calendar_events(provider_id);