ALTER TABLE public.employees ADD COLUMN IF NOT EXISTS salario_declarado_imss numeric;
COMMENT ON COLUMN public.employees.salario_declarado_imss IS 'Salario mensual declarado ante el IMSS; NULL = igual a salario_mensual';

CREATE OR REPLACE FUNCTION public.restrict_employee_self_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  IF is_admin_or_hr(auth.uid()) THEN RETURN NEW; END IF;
  NEW.salario_mensual := OLD.salario_mensual;
  NEW.salario_diario := OLD.salario_diario;
  NEW.salario_declarado_imss := OLD.salario_declarado_imss;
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

CREATE TABLE public.employer_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institucion text NOT NULL CHECK (institucion IN ('imss','gobierno','sat')),
  periodo_cubierto text,
  periodo_recibo text NOT NULL CHECK (periodo_recibo ~ '^\d{4}-(0[1-9]|1[0-2])-Q2$'),
  fecha_pago date NOT NULL,
  folio text,
  total numeric(12,2) NOT NULL CHECK (total > 0),
  conceptos jsonb NOT NULL DEFAULT '[]'::jsonb,
  comprobante_path text,
  distribuir_todos boolean NOT NULL DEFAULT false,
  notas text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX employer_payments_periodo_recibo_idx ON public.employer_payments (periodo_recibo);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.employer_payments TO authenticated;
GRANT ALL ON public.employer_payments TO service_role;
ALTER TABLE public.employer_payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin y RRHH leen pagos patronales" ON public.employer_payments FOR SELECT TO authenticated USING ((select public.is_admin_or_hr((select auth.uid()))));
CREATE POLICY "Admin y RRHH crean pagos patronales" ON public.employer_payments FOR INSERT TO authenticated WITH CHECK ((select public.is_admin_or_hr((select auth.uid()))));
CREATE POLICY "Admin y RRHH corrigen pagos patronales" ON public.employer_payments FOR UPDATE TO authenticated USING ((select public.is_admin_or_hr((select auth.uid())))) WITH CHECK ((select public.is_admin_or_hr((select auth.uid()))));
CREATE POLICY "Admin elimina pagos patronales" ON public.employer_payments FOR DELETE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
CREATE TRIGGER update_employer_payments_updated_at BEFORE UPDATE ON public.employer_payments FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.employer_payment_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id uuid NOT NULL REFERENCES public.employer_payments(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  salario_declarado numeric(12,2) NOT NULL DEFAULT 0,
  monto numeric(12,2) NOT NULL CHECK (monto >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (payment_id, employee_id)
);
CREATE INDEX employer_payment_allocations_employee_idx ON public.employer_payment_allocations (employee_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.employer_payment_allocations TO authenticated;
GRANT ALL ON public.employer_payment_allocations TO service_role;
ALTER TABLE public.employer_payment_allocations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin y RRHH leen reparto patronal" ON public.employer_payment_allocations FOR SELECT TO authenticated USING ((select public.is_admin_or_hr((select auth.uid()))));
CREATE POLICY "Admin y RRHH crean reparto patronal" ON public.employer_payment_allocations FOR INSERT TO authenticated WITH CHECK ((select public.is_admin_or_hr((select auth.uid()))));
CREATE POLICY "Admin y RRHH corrigen reparto patronal" ON public.employer_payment_allocations FOR UPDATE TO authenticated USING ((select public.is_admin_or_hr((select auth.uid())))) WITH CHECK ((select public.is_admin_or_hr((select auth.uid()))));
CREATE POLICY "Admin y RRHH eliminan reparto patronal" ON public.employer_payment_allocations FOR DELETE TO authenticated USING ((select public.is_admin_or_hr((select auth.uid()))));

-- Aportaciones por empleado y recibo. Admin/RRHH ven a todos; cada empleado solo lo suyo.
-- No devuelve el total de la empresa ni la ruta del comprobante.
CREATE OR REPLACE FUNCTION public.get_employer_contributions(p_periodo text)
 RETURNS TABLE(employee_id uuid, payment_id uuid, institucion text, concepto text, monto numeric, fecha_pago date, periodo_cubierto text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH visibles AS (
    SELECT a.employee_id, a.monto AS parte, p.*
    FROM public.employer_payment_allocations a
    JOIN public.employer_payments p ON p.id = a.payment_id
    WHERE p.periodo_recibo = p_periodo AND a.monto > 0
      AND (public.is_admin_or_hr(auth.uid())
        OR a.employee_id IN (SELECT e.id FROM public.employees e WHERE e.auth_user_id = auth.uid() AND e.activo AND NOT COALESCE(e.portal_blocked,false)))
  )
  SELECT v.employee_id, v.id, v.institucion, NULL::text, v.parte, v.fecha_pago, v.periodo_cubierto
  FROM visibles v WHERE jsonb_array_length(v.conceptos) = 0
  UNION ALL
  SELECT v.employee_id, v.id, v.institucion, c->>'concepto', round((c->>'monto')::numeric * v.parte / v.total, 2), v.fecha_pago, v.periodo_cubierto
  FROM visibles v, jsonb_array_elements(v.conceptos) c WHERE jsonb_array_length(v.conceptos) > 0
$function$;
REVOKE EXECUTE ON FUNCTION public.get_employer_contributions(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_employer_contributions(text) TO authenticated, service_role;

CREATE POLICY "Admin/RRHH leen pagos patronales" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'pagos_patronales' AND public.is_admin_or_hr(auth.uid()));
CREATE POLICY "Admin/RRHH suben pagos patronales" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'pagos_patronales' AND public.is_admin_or_hr(auth.uid()));
CREATE POLICY "Admin/RRHH borran pagos patronales" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'pagos_patronales' AND public.is_admin_or_hr(auth.uid()));

-- Comprobantes de pagos patronales: almacenamiento privado (solo admin/RRHH por las políticas de arriba).
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('pagos_patronales', 'pagos_patronales', false, 10485760, ARRAY['image/jpeg','image/png','image/webp','application/pdf'])
ON CONFLICT (id) DO NOTHING;
