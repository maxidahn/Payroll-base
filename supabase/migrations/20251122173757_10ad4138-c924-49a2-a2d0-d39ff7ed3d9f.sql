-- Agregar campo para registrar quién aprobó el ajuste salarial
ALTER TABLE public.salary_history
ADD COLUMN aprobado_por TEXT;

-- Agregar comentario para documentar el campo
COMMENT ON COLUMN public.salary_history.aprobado_por IS 'Email del usuario que aprobó el ajuste salarial';