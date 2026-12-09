CREATE TABLE public.recommendation_letters (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
 fecha_carta date NOT NULL,
 fecha_inicio date NOT NULL,
 fecha_fin date,
 puesto text,
 texto text NOT NULL,
 firmante_nombre text NOT NULL,
 firmante_cargo text,
 created_by uuid DEFAULT auth.uid(),
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.recommendation_letters TO authenticated;
GRANT ALL ON public.recommendation_letters TO service_role;
ALTER TABLE public.recommendation_letters ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin/HR manage letters" ON public.recommendation_letters FOR ALL TO authenticated
USING (public.is_admin_or_hr(auth.uid())) WITH CHECK (public.is_admin_or_hr(auth.uid()));
CREATE INDEX ON public.recommendation_letters(employee_id);