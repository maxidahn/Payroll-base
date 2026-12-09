-- Create liquidaciones table for employee termination settlements
CREATE TABLE public.liquidaciones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('renuncia', 'desvinculacion')),
  estado text NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'aprobado', 'rechazado', 'cancelado')),
  
  -- Calculation fields (editable)
  salario_diario numeric NOT NULL DEFAULT 0,
  dias_trabajados_periodo numeric NOT NULL DEFAULT 0,
  salario_proporcional numeric NOT NULL DEFAULT 0,
  dias_vacaciones_pendientes numeric NOT NULL DEFAULT 0,
  vacaciones_monto numeric NOT NULL DEFAULT 0,
  prima_vacacional numeric NOT NULL DEFAULT 0,
  aguinaldo_proporcional numeric NOT NULL DEFAULT 0,
  indemnizacion_3_meses numeric NOT NULL DEFAULT 0,
  prima_antiguedad numeric NOT NULL DEFAULT 0,
  total_liquidacion numeric NOT NULL DEFAULT 0,
  
  -- Audit fields
  comentarios text,
  fecha_liquidacion date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamp with time zone DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  aprobado_at timestamp with time zone,
  aprobado_por uuid REFERENCES auth.users(id),
  rechazado_motivo text,
  
  CONSTRAINT liquidaciones_employee_unique UNIQUE (employee_id, estado) 
    DEFERRABLE INITIALLY DEFERRED
);

-- Enable RLS
ALTER TABLE public.liquidaciones ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Admin and HR can view all liquidaciones"
ON public.liquidaciones FOR SELECT
USING (is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin and HR can insert liquidaciones"
ON public.liquidaciones FOR INSERT
WITH CHECK (is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin and HR can update liquidaciones"
ON public.liquidaciones FOR UPDATE
USING (is_admin_or_hr(auth.uid()))
WITH CHECK (is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin can delete liquidaciones"
ON public.liquidaciones FOR DELETE
USING (has_role(auth.uid(), 'admin'::app_role));