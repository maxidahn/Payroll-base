CREATE TABLE public.leader_checklist_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  texto text NOT NULL,
  frecuencia text NOT NULL DEFAULT 'diaria' CHECK (frecuencia IN ('diaria','semanal','quincenal','mensual')),
  orden integer NOT NULL DEFAULT 0,
  activo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.leader_checklist_items TO authenticated;
GRANT ALL ON public.leader_checklist_items TO service_role;
ALTER TABLE public.leader_checklist_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read checklist items" ON public.leader_checklist_items FOR SELECT TO authenticated USING (true);
CREATE POLICY "admin manage checklist items" ON public.leader_checklist_items FOR ALL TO authenticated
  USING (public.is_admin_or_hr(auth.uid())) WITH CHECK (public.is_admin_or_hr(auth.uid()));

CREATE OR REPLACE FUNCTION public.current_leader_employee_id()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id FROM public.employees
  WHERE auth_user_id = auth.uid() AND activo = true AND es_lider_sucursal = true AND portal_blocked = false
  LIMIT 1
$$;

CREATE TABLE public.leader_checklist_checks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL REFERENCES public.leader_checklist_items(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  periodo_inicio date NOT NULL,
  checked_at timestamptz NOT NULL DEFAULT now(),
  comentario text,
  UNIQUE (item_id, employee_id, periodo_inicio)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.leader_checklist_checks TO authenticated;
GRANT ALL ON public.leader_checklist_checks TO service_role;
ALTER TABLE public.leader_checklist_checks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "leader own checks" ON public.leader_checklist_checks FOR ALL TO authenticated
  USING (employee_id = public.current_leader_employee_id())
  WITH CHECK (employee_id = public.current_leader_employee_id());
CREATE POLICY "admin read checks" ON public.leader_checklist_checks FOR SELECT TO authenticated
  USING (public.is_admin_or_hr(auth.uid()));