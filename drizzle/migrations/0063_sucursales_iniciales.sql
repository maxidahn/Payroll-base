-- La columna de iniciales de sucursal existía solo en la base original (se creó fuera de las
-- migraciones). La app la usa en el tablero y en Configuración → Sucursales, así que una
-- instalación nueva fallaba al cargarla.
ALTER TABLE public.sucursales ADD COLUMN IF NOT EXISTS iniciales text;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'iniciales_length_check' AND conrelid = 'public.sucursales'::regclass
  ) THEN
    ALTER TABLE public.sucursales ADD CONSTRAINT iniciales_length_check CHECK (length(iniciales) <= 3);
  END IF;
END $$;
