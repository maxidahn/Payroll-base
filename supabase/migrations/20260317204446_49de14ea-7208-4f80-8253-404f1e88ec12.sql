ALTER TABLE public.employees ADD COLUMN asistencia_requerida boolean NOT NULL DEFAULT true;

-- For existing employees, set to false so admin enables manually
UPDATE public.employees SET asistencia_requerida = false;