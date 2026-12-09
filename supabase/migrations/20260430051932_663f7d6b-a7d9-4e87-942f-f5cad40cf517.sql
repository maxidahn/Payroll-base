
-- 1. Eliminar el registro de ausencia errónea de Andrea Martínez (29 abril 2026)
DELETE FROM public.attendance_records
WHERE id = 'c17e00ea-8bed-4f40-ac99-39fa02495142';

-- 2. Restaurar día trabajado, salario y bono de puntualidad en su nómina Q2 abril
UPDATE public.payroll
SET 
  dias_trabajados = 15,
  salario_quincenal_calculado = 5500,
  total_pagar = 5500 + COALESCE(bonos,0) + COALESCE(aguinaldo,0) - COALESCE(descuentos,0) - COALESCE(adelantos,0),
  bono_puntualidad_excluido = false,
  bono_puntualidad_descuento_pct = 100,
  bono_puntualidad_comentario = NULL
WHERE id = '639e7bfc-2acd-4dd7-932e-766fb6159ce6';
