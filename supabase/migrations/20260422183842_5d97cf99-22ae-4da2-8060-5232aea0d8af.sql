ALTER TABLE public.suppliers ADD COLUMN IF NOT EXISTS cutoff_day_of_week SMALLINT NULL CHECK (cutoff_day_of_week IS NULL OR (cutoff_day_of_week >= 0 AND cutoff_day_of_week <= 6));

COMMENT ON COLUMN public.suppliers.cutoff_day_of_week IS 'Día límite semanal para pedidos a este proveedor. 0=Domingo .. 6=Sábado. NULL = sin límite.';