-- Agregar campo para registrar quién confirma el pago
ALTER TABLE public.payroll 
ADD COLUMN pagado_por UUID REFERENCES auth.users(id);

-- Agregar comentario para documentar el campo
COMMENT ON COLUMN public.payroll.pagado_por IS 'Usuario que confirmó el pago';