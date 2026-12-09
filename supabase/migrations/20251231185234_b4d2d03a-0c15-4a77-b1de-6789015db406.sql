-- Remove the restrictive CHECK CONSTRAINT on sucursal column
ALTER TABLE public.employees DROP CONSTRAINT IF EXISTS employees_sucursal_check;