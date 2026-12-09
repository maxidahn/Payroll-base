ALTER TABLE public.employees ADD COLUMN IF NOT EXISTS puede_ver_proveedores boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.can_view_providers(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.is_admin_or_hr(_user_id) OR EXISTS (
    SELECT 1 FROM public.employees WHERE auth_user_id = _user_id AND activo = true AND puede_ver_proveedores = true)
$$;

CREATE TABLE public.service_providers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profesion text NOT NULL,
  nombre text NOT NULL,
  email text,
  celular text,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  created_by_nombre text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.service_providers TO authenticated;
GRANT ALL ON public.service_providers TO service_role;
ALTER TABLE public.service_providers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "View providers" ON public.service_providers FOR SELECT TO authenticated
  USING (public.can_view_providers(auth.uid()));
CREATE POLICY "Add providers" ON public.service_providers FOR INSERT TO authenticated
  WITH CHECK (public.can_view_providers(auth.uid()) AND created_by = auth.uid());
CREATE POLICY "Edit own or admin" ON public.service_providers FOR UPDATE TO authenticated
  USING (public.can_view_providers(auth.uid()) AND (created_by = auth.uid() OR public.has_role(auth.uid(),'admin')))
  WITH CHECK (public.can_view_providers(auth.uid()));
CREATE POLICY "Delete own or admin" ON public.service_providers FOR DELETE TO authenticated
  USING (public.can_view_providers(auth.uid()) AND (created_by = auth.uid() OR public.has_role(auth.uid(),'admin')));

CREATE OR REPLACE FUNCTION public.set_provider_author()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT trim(coalesce(nombre,'') || ' ' || coalesce(apellido,'')) INTO n FROM public.employees WHERE auth_user_id = auth.uid() LIMIT 1;
    IF n IS NULL OR n = '' THEN
      SELECT coalesce(nickname, '') INTO n FROM public.user_roles WHERE user_id = auth.uid() AND nickname IS NOT NULL LIMIT 1;
    END IF;
    IF n IS NULL OR n = '' THEN n := coalesce(public.get_user_email(auth.uid()), 'Administrador'); END IF;
    NEW.created_by := coalesce(auth.uid(), NEW.created_by);
    NEW.created_by_nombre := n;
  ELSE
    NEW.created_by := OLD.created_by;
    NEW.created_by_nombre := OLD.created_by_nombre;
    NEW.created_at := OLD.created_at;
    NEW.updated_at := now();
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_provider_author BEFORE INSERT OR UPDATE ON public.service_providers
  FOR EACH ROW EXECUTE FUNCTION public.set_provider_author();

CREATE OR REPLACE FUNCTION public.restrict_employee_self_update()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  IF is_admin_or_hr(auth.uid()) THEN RETURN NEW; END IF;
  NEW.salario_mensual := OLD.salario_mensual;
  NEW.salario_diario := OLD.salario_diario;
  NEW.bono_productividad := OLD.bono_productividad;
  NEW.bono_puntualidad := OLD.bono_puntualidad;
  NEW.bono_ventas := OLD.bono_ventas;
  NEW.bono_ventas_porcentaje := OLD.bono_ventas_porcentaje;
  NEW.propinas_promedio := OLD.propinas_promedio;
  NEW.fecha_ingreso := OLD.fecha_ingreso;
  NEW.fecha_fin_contrato := OLD.fecha_fin_contrato;
  NEW.activo := OLD.activo;
  NEW.tipo_contratacion := OLD.tipo_contratacion;
  NEW.puesto := OLD.puesto;
  NEW.sucursal := OLD.sucursal;
  NEW.employee_number := OLD.employee_number;
  NEW.auth_user_id := OLD.auth_user_id;
  NEW.portal_blocked := OLD.portal_blocked;
  NEW.asistencia_requerida := OLD.asistencia_requerida;
  NEW.hora_entrada := OLD.hora_entrada;
  NEW.hora_salida := OLD.hora_salida;
  NEW.horario := OLD.horario;
  NEW.es_lider_sucursal := OLD.es_lider_sucursal;
  NEW.puede_generar_cotizaciones := OLD.puede_generar_cotizaciones;
  NEW.puede_cargar_compras := OLD.puede_cargar_compras;
  NEW.puede_pedir_insumos := OLD.puede_pedir_insumos;
  NEW.puede_comprar_insumos := OLD.puede_comprar_insumos;
  NEW.sin_nomina := OLD.sin_nomina;
  NEW.puede_ver_proveedores := OLD.puede_ver_proveedores;
  RETURN NEW;
END;
$function$;