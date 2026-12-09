-- Agregar campos de bonos al historial salarial para tener el esquema completo
ALTER TABLE public.salary_history
ADD COLUMN bono_puntualidad_anterior NUMERIC DEFAULT 0,
ADD COLUMN bono_productividad_anterior NUMERIC DEFAULT 0,
ADD COLUMN bono_ventas_anterior BOOLEAN DEFAULT false,
ADD COLUMN bono_ventas_porcentaje_anterior NUMERIC DEFAULT 0,
ADD COLUMN bono_puntualidad_nuevo NUMERIC DEFAULT 0,
ADD COLUMN bono_productividad_nuevo NUMERIC DEFAULT 0,
ADD COLUMN bono_ventas_nuevo BOOLEAN DEFAULT false,
ADD COLUMN bono_ventas_porcentaje_nuevo NUMERIC DEFAULT 0;

-- Agregar comentarios para documentar los campos
COMMENT ON COLUMN public.salary_history.bono_puntualidad_anterior IS 'Bono de puntualidad antes del ajuste';
COMMENT ON COLUMN public.salary_history.bono_productividad_anterior IS 'Bono de productividad antes del ajuste';
COMMENT ON COLUMN public.salary_history.bono_ventas_anterior IS 'Si tenía bono de ventas antes del ajuste';
COMMENT ON COLUMN public.salary_history.bono_ventas_porcentaje_anterior IS 'Porcentaje de bono de ventas antes del ajuste';
COMMENT ON COLUMN public.salary_history.bono_puntualidad_nuevo IS 'Bono de puntualidad después del ajuste';
COMMENT ON COLUMN public.salary_history.bono_productividad_nuevo IS 'Bono de productividad después del ajuste';
COMMENT ON COLUMN public.salary_history.bono_ventas_nuevo IS 'Si tiene bono de ventas después del ajuste';
COMMENT ON COLUMN public.salary_history.bono_ventas_porcentaje_nuevo IS 'Porcentaje de bono de ventas después del ajuste';