-- Add approval workflow fields to vacations table
ALTER TABLE public.vacations 
ADD COLUMN estado text NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'aprobado', 'rechazado')),
ADD COLUMN aprobado_por uuid REFERENCES auth.users(id),
ADD COLUMN aprobado_at timestamp with time zone,
ADD COLUMN rechazado_motivo text;

-- Add approval workflow fields to salary_history table  
ALTER TABLE public.salary_history
ADD COLUMN estado text NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'aprobado', 'rechazado')),
ADD COLUMN aprobado_at timestamp with time zone,
ADD COLUMN rechazado_motivo text;

-- Note: salary_history already has aprobado_por field (text type for email)
-- We'll add a new field for the UUID
ALTER TABLE public.salary_history
ADD COLUMN aprobado_por_id uuid REFERENCES auth.users(id);

-- Create index for filtering by status
CREATE INDEX idx_vacations_estado ON public.vacations(estado);
CREATE INDEX idx_salary_history_estado ON public.salary_history(estado);

-- Update existing records to 'aprobado' status (they were already applied)
UPDATE public.vacations SET estado = 'aprobado' WHERE estado = 'pendiente';
UPDATE public.salary_history SET estado = 'aprobado' WHERE estado = 'pendiente';