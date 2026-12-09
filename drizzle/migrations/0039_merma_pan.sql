CREATE OR REPLACE FUNCTION public.current_leader_sucursal() RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT sucursal FROM public.employees WHERE auth_user_id=auth.uid() AND activo AND es_lider_sucursal AND NOT COALESCE(portal_blocked,false) LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.current_leader_sucursal() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_leader_sucursal() TO authenticated, service_role;

CREATE TABLE public.merma_conteos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sucursal text NOT NULL,
  fecha date NOT NULL,
  tipo text NOT NULL CHECK (tipo IN ('apertura','cierre')),
  articulo_id text NOT NULL,
  articulo_nombre text NOT NULL,
  horneado numeric NOT NULL DEFAULT 0 CHECK (horneado >= 0),
  sobrante_inicio numeric NOT NULL DEFAULT 0 CHECK (sobrante_inicio >= 0),
  sobrante numeric NOT NULL DEFAULT 0 CHECK (sobrante >= 0),
  guardado numeric NOT NULL DEFAULT 0 CHECK (guardado >= 0),
  employee_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (sucursal, fecha, tipo, articulo_id)
);
CREATE TABLE public.merma_registros (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sucursal text NOT NULL,
  fecha date NOT NULL,
  articulo_id text NOT NULL,
  articulo_nombre text NOT NULL,
  cantidad numeric NOT NULL CHECK (cantidad > 0),
  nota text CHECK (char_length(nota) <= 500),
  employee_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX merma_conteos_fecha_idx ON public.merma_conteos (fecha);
CREATE INDEX merma_registros_fecha_idx ON public.merma_registros (fecha);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.merma_conteos TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.merma_registros TO authenticated;
GRANT ALL ON public.merma_conteos TO service_role;
GRANT ALL ON public.merma_registros TO service_role;
ALTER TABLE public.merma_conteos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.merma_registros ENABLE ROW LEVEL SECURITY;

CREATE POLICY club_internal_isolation ON public.merma_conteos AS RESTRICTIVE FOR ALL TO authenticated USING (public.is_internal_user(auth.uid())) WITH CHECK (public.is_internal_user(auth.uid()));
CREATE POLICY club_internal_isolation ON public.merma_registros AS RESTRICTIVE FOR ALL TO authenticated USING (public.is_internal_user(auth.uid())) WITH CHECK (public.is_internal_user(auth.uid()));

CREATE POLICY "Admin/HR manage merma conteos" ON public.merma_conteos FOR ALL TO authenticated USING (public.is_admin_or_hr(auth.uid())) WITH CHECK (public.is_admin_or_hr(auth.uid()));
CREATE POLICY "Leaders manage own branch conteos" ON public.merma_conteos FOR ALL TO authenticated
  USING (sucursal = public.current_leader_sucursal()) WITH CHECK (sucursal = public.current_leader_sucursal() AND employee_id = public.current_leader_employee_id());
CREATE POLICY "Admin/HR manage merma registros" ON public.merma_registros FOR ALL TO authenticated USING (public.is_admin_or_hr(auth.uid())) WITH CHECK (public.is_admin_or_hr(auth.uid()));
CREATE POLICY "Leaders view all merma registros" ON public.merma_registros FOR SELECT TO authenticated USING (public.current_leader_employee_id() IS NOT NULL);
CREATE POLICY "Leaders add own branch registros" ON public.merma_registros FOR INSERT TO authenticated
  WITH CHECK (sucursal = public.current_leader_sucursal() AND employee_id = public.current_leader_employee_id());
CREATE POLICY "Leaders delete own registros" ON public.merma_registros FOR DELETE TO authenticated
  USING (employee_id = public.current_leader_employee_id() AND fecha = (now() AT TIME ZONE 'America/Mexico_City')::date);

CREATE TRIGGER merma_conteos_updated BEFORE UPDATE ON public.merma_conteos FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();