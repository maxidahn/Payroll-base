ALTER TABLE public.calendar_events ADD COLUMN recurrence_interval integer NOT NULL DEFAULT 1;
ALTER TABLE public.calendar_events ADD CONSTRAINT calendar_recurrence_interval_positive CHECK (recurrence_interval > 0);
COMMENT ON COLUMN public.calendar_events.recurrence_interval IS 'Positive repetition multiplier; legacy quincenal and semestral retain their base 14-day and 6-month intervals.';