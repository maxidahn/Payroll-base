ALTER TABLE public.payroll 
  ADD COLUMN bono_puntualidad_descuento_pct integer NOT NULL DEFAULT 100,
  ADD COLUMN bono_productividad_descuento_pct integer NOT NULL DEFAULT 100,
  ADD COLUMN bono_puntualidad_comentario text,
  ADD COLUMN bono_productividad_comentario text;