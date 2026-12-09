ALTER TABLE public.employees ADD COLUMN IF NOT EXISTS puede_comprar_insumos boolean NOT NULL DEFAULT false;
ALTER TABLE public.supply_order_items
  ADD COLUMN IF NOT EXISTS comprado boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS comprado_at timestamptz,
  ADD COLUMN IF NOT EXISTS comprado_por uuid,
  ADD COLUMN IF NOT EXISTS nota_compra text;

CREATE OR REPLACE FUNCTION public.is_supply_buyer(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.employees WHERE auth_user_id = _user_id AND activo = true
    AND COALESCE(portal_blocked,false) = false AND puede_comprar_insumos = true);
$$;

CREATE OR REPLACE FUNCTION public.get_buyer_supply_list()
RETURNS TABLE(line_id uuid, consolidation_id uuid, consolidation_created_at timestamptz, proveedor text,
  insumo text, insumo_orden integer, cantidad numeric, unidad text, sucursal text, solicitante text,
  comprado boolean, comprado_at timestamptz, nota_compra text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT soi.id, c.id, c.created_at, COALESCE(s.nombre,'Sin proveedor'), si.nombre, si.orden,
    soi.cantidad, soi.unidad, so.sucursal, trim(e.nombre || ' ' || COALESCE(e.apellido,'')),
    soi.comprado, soi.comprado_at, soi.nota_compra
  FROM public.supply_consolidations c
  JOIN public.supply_orders so ON so.consolidation_id = c.id
  JOIN public.supply_order_items soi ON soi.order_id = so.id
  JOIN public.supply_items si ON si.id = soi.supply_item_id
  LEFT JOIN public.suppliers s ON s.id = si.supplier_id
  JOIN public.employees e ON e.id = so.employee_id
  WHERE (public.is_supply_buyer(auth.uid()) OR public.is_admin_or_hr(auth.uid()))
    AND c.created_at >= now() - interval '60 days'
  ORDER BY c.created_at DESC, 4, si.orden, so.sucursal;
$$;

CREATE OR REPLACE FUNCTION public.mark_supply_line(p_line_id uuid, p_comprado boolean, p_nota text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_emp uuid;
BEGIN
  IF NOT (public.is_supply_buyer(auth.uid()) OR public.is_admin_or_hr(auth.uid())) THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;
  IF p_nota IS NOT NULL AND char_length(p_nota) > 300 THEN
    RAISE EXCEPTION 'La nota debe tener máximo 300 caracteres';
  END IF;
  SELECT id INTO v_emp FROM public.employees WHERE auth_user_id = auth.uid() LIMIT 1;
  UPDATE public.supply_order_items SET
    comprado = p_comprado,
    comprado_at = CASE WHEN p_comprado THEN now() ELSE NULL END,
    comprado_por = CASE WHEN p_comprado THEN v_emp ELSE NULL END,
    nota_compra = NULLIF(trim(COALESCE(p_nota,'')), '')
  WHERE id = p_line_id
    AND order_id IN (SELECT id FROM public.supply_orders WHERE consolidation_id IS NOT NULL);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_buyer_supply_list() FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.mark_supply_line(uuid, boolean, text) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.get_buyer_supply_list() TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_supply_line(uuid, boolean, text) TO authenticated;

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
  RETURN NEW;
END;
$function$;