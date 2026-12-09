-- Replace overly broad uniqueness on liquidation status with an active-only rule.
-- The old constraint blocked multiple historical rows with the same final status
-- (for example, more than one cancelled settlement for the same employee),
-- which prevented reverting an approved liquidation to cancelled.

ALTER TABLE public.liquidaciones
DROP CONSTRAINT IF EXISTS liquidaciones_employee_unique;

CREATE UNIQUE INDEX IF NOT EXISTS liquidaciones_employee_active_unique
ON public.liquidaciones (employee_id)
WHERE estado IN ('pendiente', 'aprobado');