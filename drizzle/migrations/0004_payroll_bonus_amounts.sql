ALTER TABLE public.payroll ADD COLUMN IF NOT EXISTS bono_puntualidad_monto numeric;
ALTER TABLE public.payroll ADD COLUMN IF NOT EXISTS bono_productividad_monto numeric;

-- Backfill montos de bonos en nóminas no pagadas de Q2 desde el valor vigente del empleado
UPDATE public.payroll p
SET bono_puntualidad_monto = e.bono_puntualidad,
    bono_productividad_monto = e.bono_productividad
FROM public.employees e
WHERE p.employee_id = e.id
  AND p.pagado = false
  AND p.periodo LIKE '%-Q2'
  AND (p.bono_puntualidad_monto IS NULL OR p.bono_productividad_monto IS NULL);