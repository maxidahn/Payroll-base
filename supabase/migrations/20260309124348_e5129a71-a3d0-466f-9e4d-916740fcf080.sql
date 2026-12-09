
-- Add hora_entrada and hora_salida columns to employees
ALTER TABLE public.employees
  ADD COLUMN IF NOT EXISTS hora_entrada time,
  ADD COLUMN IF NOT EXISTS hora_salida time;

-- Add is_late flag to attendance_records
ALTER TABLE public.attendance_records
  ADD COLUMN IF NOT EXISTS is_late boolean DEFAULT false;
