-- Agregar campo para porcentaje de bono de ventas
ALTER TABLE public.employees 
ADD COLUMN bono_ventas_porcentaje numeric DEFAULT 0;