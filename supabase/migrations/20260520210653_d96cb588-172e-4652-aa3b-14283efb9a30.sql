ALTER TABLE public.payroll
  ADD COLUMN IF NOT EXISTS bono_puntualidad_override_manual boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS bono_productividad_override_manual boolean NOT NULL DEFAULT false;