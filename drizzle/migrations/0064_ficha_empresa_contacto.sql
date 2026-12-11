-- Ficha de la empresa: datos de contacto (teléfono y correo). Aparecen en la ficha y en las cotizaciones.
ALTER TABLE public.empresa_config ADD COLUMN IF NOT EXISTS telefono text;
ALTER TABLE public.empresa_config ADD COLUMN IF NOT EXISTS correo_contacto text;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'empresa_config_correo_contacto_check' AND conrelid = 'public.empresa_config'::regclass
  ) THEN
    ALTER TABLE public.empresa_config ADD CONSTRAINT empresa_config_correo_contacto_check
      CHECK (correo_contacto IS NULL OR correo_contacto ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$');
  END IF;
END $$;
