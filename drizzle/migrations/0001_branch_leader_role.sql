ALTER TABLE public.employees ADD COLUMN IF NOT EXISTS es_lider_sucursal boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.is_branch_leader_of(_user_id uuid, _employee_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.employees l
    JOIN public.employees t ON t.sucursal = l.sucursal
    WHERE l.auth_user_id = _user_id AND l.activo = true AND l.es_lider_sucursal = true
      AND COALESCE(l.portal_blocked,false) = false
      AND t.id = _employee_id AND t.activo = true
  );
$$;

CREATE OR REPLACE FUNCTION public.get_branch_team()
RETURNS TABLE(id uuid, nombre text, apellido text, puesto text, avatar_url text, asistencia_requerida boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT t.id, t.nombre, t.apellido, t.puesto, t.avatar_url, t.asistencia_requerida
  FROM public.employees l
  JOIN public.employees t ON t.sucursal = l.sucursal AND t.activo = true
  WHERE l.auth_user_id = auth.uid() AND l.activo = true AND l.es_lider_sucursal = true
    AND COALESCE(l.portal_blocked,false) = false
  ORDER BY t.nombre;
$$;
GRANT EXECUTE ON FUNCTION public.get_branch_team() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_branch_leader_of(uuid, uuid) TO authenticated;

CREATE POLICY "Branch leaders view team vacations" ON public.vacations FOR SELECT TO authenticated
  USING (public.is_branch_leader_of(auth.uid(), employee_id));
CREATE POLICY "Branch leaders view team attendance" ON public.attendance_records FOR SELECT TO authenticated
  USING (public.is_branch_leader_of(auth.uid(), employee_id));
CREATE POLICY "Branch leaders view team requests" ON public.employee_requests FOR SELECT TO authenticated
  USING (public.is_branch_leader_of(auth.uid(), employee_id));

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
  RETURN NEW;
END;
$function$;