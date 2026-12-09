-- Add new fields to employees table for Google Sheets sync
ALTER TABLE public.employees
ADD COLUMN IF NOT EXISTS email text,
ADD COLUMN IF NOT EXISTS telefono text,
ADD COLUMN IF NOT EXISTS direccion text,
ADD COLUMN IF NOT EXISTS tipo_identificacion text,
ADD COLUMN IF NOT EXISTS numero_identificacion text,
ADD COLUMN IF NOT EXISTS contacto_emergencia_1_nombre text,
ADD COLUMN IF NOT EXISTS contacto_emergencia_1_telefono text,
ADD COLUMN IF NOT EXISTS contacto_emergencia_1_parentesco text,
ADD COLUMN IF NOT EXISTS contacto_emergencia_2_nombre text,
ADD COLUMN IF NOT EXISTS contacto_emergencia_2_telefono text,
ADD COLUMN IF NOT EXISTS contacto_emergencia_2_parentesco text,
ADD COLUMN IF NOT EXISTS estado_salud text,
ADD COLUMN IF NOT EXISTS archivo_identificacion_url text,
ADD COLUMN IF NOT EXISTS google_sheet_row_id text,
ADD COLUMN IF NOT EXISTS last_synced_at timestamp with time zone;

-- Create sync_logs table to track synchronization history
CREATE TABLE IF NOT EXISTS public.sync_logs (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  sync_type text NOT NULL DEFAULT 'google_sheets',
  started_at timestamp with time zone NOT NULL DEFAULT now(),
  completed_at timestamp with time zone,
  status text NOT NULL DEFAULT 'running',
  employees_created integer DEFAULT 0,
  employees_updated integer DEFAULT 0,
  errors_count integer DEFAULT 0,
  details jsonb,
  created_by uuid REFERENCES auth.users(id)
);

-- Enable RLS on sync_logs
ALTER TABLE public.sync_logs ENABLE ROW LEVEL SECURITY;

-- RLS policies for sync_logs
CREATE POLICY "Admin and HR can view sync logs"
ON public.sync_logs
FOR SELECT
USING (is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin and HR can insert sync logs"
ON public.sync_logs
FOR INSERT
WITH CHECK (is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin and HR can update sync logs"
ON public.sync_logs
FOR UPDATE
USING (is_admin_or_hr(auth.uid()))
WITH CHECK (is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin can delete sync logs"
ON public.sync_logs
FOR DELETE
USING (has_role(auth.uid(), 'admin'::app_role));