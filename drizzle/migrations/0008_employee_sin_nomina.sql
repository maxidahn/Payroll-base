ALTER TABLE public.employees ADD COLUMN IF NOT EXISTS sin_nomina boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.employees.sin_nomina IS 'true = perfil operativo (ej. comprador de insumos) que no cobra nómina; no se le generan quincenas';

CREATE OR REPLACE FUNCTION public.skip_payroll_for_sin_nomina()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.employees WHERE id = NEW.employee_id AND sin_nomina = true) THEN
    RETURN NULL;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.skip_payroll_for_sin_nomina() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_skip_payroll_sin_nomina ON public.payroll;
CREATE TRIGGER trg_skip_payroll_sin_nomina BEFORE INSERT ON public.payroll
FOR EACH ROW EXECUTE FUNCTION public.skip_payroll_for_sin_nomina();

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
  RETURN NEW;
END;
$function$;