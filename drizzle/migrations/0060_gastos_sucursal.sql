CREATE TABLE public.branch_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sucursal text NOT NULL CHECK (char_length(trim(sucursal)) > 0),
  proveedor text NOT NULL CHECK (char_length(trim(proveedor)) BETWEEN 1 AND 150),
  fecha date NOT NULL,
  monto numeric(12,2) NOT NULL CHECK (monto > 0 AND monto <= 10000000),
  metodo_pago text NOT NULL CHECK (metodo_pago IN ('efectivo_caja','transferencia','tarjeta_credito')),
  detalle text CHECK (detalle IS NULL OR char_length(detalle) <= 1000),
  ticket_caja_path text,
  comprobante_path text NOT NULL,
  employee_id uuid REFERENCES public.employees(id) ON DELETE SET NULL,
  created_by uuid,
  registrado_por_nombre text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT branch_expenses_ticket_caja_efectivo CHECK (metodo_pago <> 'efectivo_caja' OR ticket_caja_path IS NOT NULL)
);
CREATE INDEX branch_expenses_sucursal_fecha_idx ON public.branch_expenses (sucursal, fecha DESC);
CREATE INDEX branch_expenses_fecha_idx ON public.branch_expenses (fecha DESC);
CREATE INDEX branch_expenses_employee_id_idx ON public.branch_expenses (employee_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.branch_expenses TO authenticated;
GRANT ALL ON public.branch_expenses TO service_role;
ALTER TABLE public.branch_expenses ENABLE ROW LEVEL SECURITY;

CREATE POLICY club_internal_isolation ON public.branch_expenses AS RESTRICTIVE FOR ALL TO authenticated
  USING ((select public.is_internal_user((select auth.uid())))) WITH CHECK ((select public.is_internal_user((select auth.uid()))));

CREATE POLICY "Admin y líder de la sucursal ven gastos" ON public.branch_expenses FOR SELECT TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin')) OR sucursal = (select public.current_leader_sucursal()));
CREATE POLICY "Admin y líder registran gastos de su sucursal" ON public.branch_expenses FOR INSERT TO authenticated
  WITH CHECK ((select public.has_role((select auth.uid()), 'admin'))
    OR (sucursal = (select public.current_leader_sucursal()) AND employee_id = (select public.current_leader_employee_id())));
CREATE POLICY "Admin corrige gastos" ON public.branch_expenses FOR UPDATE TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin'))) WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admin elimina; líder solo lo propio del día" ON public.branch_expenses FOR DELETE TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin'))
    OR (employee_id = (select public.current_leader_employee_id())
        AND sucursal = (select public.current_leader_sucursal())
        AND (created_at AT TIME ZONE 'America/Mexico_City')::date = (now() AT TIME ZONE 'America/Mexico_City')::date));

CREATE OR REPLACE FUNCTION public.set_branch_expense_author() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF auth.uid() IS NOT NULL THEN
      SELECT NULLIF(trim(concat_ws(' ', nombre, apellido)), '') INTO n FROM public.employees WHERE auth_user_id = auth.uid() LIMIT 1;
      IF n IS NULL THEN
        SELECT NULLIF(trim(nickname), '') INTO n FROM public.user_roles WHERE user_id = auth.uid() AND NULLIF(trim(nickname), '') IS NOT NULL ORDER BY id LIMIT 1;
      END IF;
      NEW.created_by := auth.uid();
      NEW.registrado_por_nombre := COALESCE(n, 'Administrador');
    END IF;
  ELSE
    NEW.created_by := OLD.created_by;
    NEW.registrado_por_nombre := OLD.registrado_por_nombre;
    NEW.employee_id := OLD.employee_id;
    NEW.created_at := OLD.created_at;
    NEW.updated_at := now();
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.set_branch_expense_author() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_branch_expense_author BEFORE INSERT OR UPDATE ON public.branch_expenses
  FOR EACH ROW EXECUTE FUNCTION public.set_branch_expense_author();

CREATE POLICY "Gastos sucursal: ver comprobantes" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'gastos-sucursal' AND (
    (select public.has_role((select auth.uid()), 'admin'))
    OR ((select public.current_leader_employee_id()) IS NOT NULL AND (
      (storage.foldername(name))[1] = (select auth.uid())::text
      OR EXISTS (SELECT 1 FROM public.branch_expenses e WHERE e.sucursal = (select public.current_leader_sucursal()) AND (e.comprobante_path = name OR e.ticket_caja_path = name))
    ))
  ));
CREATE POLICY "Gastos sucursal: subir comprobantes" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'gastos-sucursal' AND (storage.foldername(name))[1] = (select auth.uid())::text AND (
    (select public.has_role((select auth.uid()), 'admin')) OR (select public.current_leader_employee_id()) IS NOT NULL
  ));
CREATE POLICY "Gastos sucursal: borrar comprobantes" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'gastos-sucursal' AND (
    (select public.has_role((select auth.uid()), 'admin'))
    OR ((select public.current_leader_employee_id()) IS NOT NULL AND (storage.foldername(name))[1] = (select auth.uid())::text)
  ));

-- Comprobantes y tickets de caja: almacenamiento privado (acceso por las políticas de arriba).
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('gastos-sucursal', 'gastos-sucursal', false, 15728640)
ON CONFLICT (id) DO NOTHING;
