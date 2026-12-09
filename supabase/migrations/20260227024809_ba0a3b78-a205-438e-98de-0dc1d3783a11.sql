ALTER TABLE public.payroll 
  ADD COLUMN bono_puntualidad_excluido boolean NOT NULL DEFAULT false,
  ADD COLUMN bono_productividad_excluido boolean NOT NULL DEFAULT false;