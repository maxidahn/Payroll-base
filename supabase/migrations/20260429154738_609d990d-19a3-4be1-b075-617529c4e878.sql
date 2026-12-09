ALTER TABLE public.employees
ADD COLUMN IF NOT EXISTS fecha_fin_contrato date;

COMMENT ON COLUMN public.employees.fecha_fin_contrato IS 'Solo para tipo_contratacion = temporal. Define el último día cubierto por el contrato.';