ALTER TABLE public.supply_items ADD COLUMN IF NOT EXISTS unidad_base text;
ALTER TABLE public.supply_items ADD COLUMN IF NOT EXISTS reemplazado_por uuid REFERENCES public.supply_items(id);

CREATE TABLE public.supply_item_presentations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supply_item_id uuid NOT NULL REFERENCES public.supply_items(id) ON DELETE CASCADE,
  nombre text NOT NULL,
  marca text,
  factor_base numeric NOT NULL CHECK (factor_base > 0),
  precio numeric CHECK (precio IS NULL OR precio >= 0),
  revisada boolean NOT NULL DEFAULT false,
  activo boolean NOT NULL DEFAULT true,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.supply_item_presentations TO authenticated;
GRANT ALL ON public.supply_item_presentations TO service_role;
ALTER TABLE public.supply_item_presentations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pres select" ON public.supply_item_presentations FOR SELECT TO authenticated USING (true);
CREATE POLICY "pres insert" ON public.supply_item_presentations FOR INSERT TO authenticated WITH CHECK (
  public.is_admin_or_hr(auth.uid()) OR public.is_supply_buyer(auth.uid())
  OR EXISTS (SELECT 1 FROM public.employees WHERE auth_user_id = auth.uid() AND activo AND puede_pedir_insumos AND NOT COALESCE(portal_blocked,false))
);
CREATE POLICY "pres update admin" ON public.supply_item_presentations FOR UPDATE TO authenticated USING (public.is_admin_or_hr(auth.uid())) WITH CHECK (public.is_admin_or_hr(auth.uid()));
CREATE POLICY "pres delete admin" ON public.supply_item_presentations FOR DELETE TO authenticated USING (public.is_admin_or_hr(auth.uid()));

ALTER TABLE public.supply_order_items
  ADD COLUMN IF NOT EXISTS estado text NOT NULL DEFAULT 'pendiente',
  ADD COLUMN IF NOT EXISTS cantidad_comprada numeric,
  ADD COLUMN IF NOT EXISTS cantidad_recibida numeric,
  ADD COLUMN IF NOT EXISTS presentacion_id uuid REFERENCES public.supply_item_presentations(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS recibido_at timestamptz,
  ADD COLUMN IF NOT EXISTS recibido_por uuid,
  ADD COLUMN IF NOT EXISTS stock_enviado_at timestamptz,
  ADD COLUMN IF NOT EXISTS stock_resultado text;
UPDATE public.supply_order_items SET estado = 'en_transito', cantidad_comprada = cantidad WHERE comprado = true;
ALTER TABLE public.supply_order_items ADD CONSTRAINT supply_order_items_estado_chk CHECK (estado IN ('pendiente','en_transito','recibido'));

CREATE TABLE public.supply_receipt_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_item_id uuid NOT NULL REFERENCES public.supply_order_items(id) ON DELETE CASCADE,
  supply_item_id uuid NOT NULL,
  sucursal text NOT NULL,
  cantidad numeric NOT NULL,
  ok boolean NOT NULL DEFAULT false,
  shopify_result text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.supply_receipt_movements TO authenticated;
GRANT ALL ON public.supply_receipt_movements TO service_role;
ALTER TABLE public.supply_receipt_movements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "receipt mov admin" ON public.supply_receipt_movements FOR SELECT TO authenticated USING (public.is_admin_or_hr(auth.uid()));

DROP FUNCTION IF EXISTS public.mark_supply_line(uuid, boolean, text);
CREATE FUNCTION public.mark_supply_line(p_line_id uuid, p_comprado boolean, p_nota text DEFAULT NULL, p_cantidad numeric DEFAULT NULL, p_presentacion uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_emp uuid; v_estado text; v_item uuid;
BEGIN
  IF NOT (public.is_supply_buyer(auth.uid()) OR public.is_admin_or_hr(auth.uid())) THEN RAISE EXCEPTION 'No autorizado'; END IF;
  IF p_nota IS NOT NULL AND char_length(p_nota) > 300 THEN RAISE EXCEPTION 'La nota debe tener máximo 300 caracteres'; END IF;
  IF p_cantidad IS NOT NULL AND p_cantidad < 0 THEN RAISE EXCEPTION 'La cantidad no puede ser negativa'; END IF;
  SELECT estado, supply_item_id INTO v_estado, v_item FROM public.supply_order_items WHERE id = p_line_id;
  IF v_estado = 'recibido' THEN RAISE EXCEPTION 'Este insumo ya fue recibido por la sucursal'; END IF;
  IF p_presentacion IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.supply_item_presentations WHERE id = p_presentacion AND supply_item_id = v_item) THEN
    RAISE EXCEPTION 'La presentación no corresponde a este insumo';
  END IF;
  SELECT id INTO v_emp FROM public.employees WHERE auth_user_id = auth.uid() LIMIT 1;
  UPDATE public.supply_order_items SET
    comprado = p_comprado,
    estado = CASE WHEN p_comprado THEN 'en_transito' ELSE 'pendiente' END,
    comprado_at = CASE WHEN p_comprado THEN now() ELSE NULL END,
    comprado_por = CASE WHEN p_comprado THEN v_emp ELSE NULL END,
    cantidad_comprada = CASE WHEN p_comprado THEN COALESCE(p_cantidad, cantidad) ELSE NULL END,
    presentacion_id = CASE WHEN p_comprado THEN p_presentacion ELSE NULL END,
    nota_compra = NULLIF(trim(COALESCE(p_nota,'')), '')
  WHERE id = p_line_id
    AND order_id IN (SELECT id FROM public.supply_orders WHERE consolidation_id IS NOT NULL);
END; $$;
GRANT EXECUTE ON FUNCTION public.mark_supply_line(uuid, boolean, text, numeric, uuid) TO authenticated;

DROP FUNCTION IF EXISTS public.get_buyer_supply_list();
CREATE FUNCTION public.get_buyer_supply_list()
RETURNS TABLE(line_id uuid, consolidation_id uuid, consolidation_created_at timestamptz, proveedor text, insumo text, supply_item_id uuid, insumo_orden integer, cantidad numeric, unidad text, sucursal text, solicitante text, comprado boolean, comprado_at timestamptz, nota_compra text, estado text, cantidad_comprada numeric, cantidad_recibida numeric, presentacion_id uuid, presentacion text, recibido_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT soi.id, c.id, c.created_at, COALESCE(s.nombre,'Sin proveedor'), si.nombre, si.id, si.orden,
    soi.cantidad, soi.unidad, so.sucursal, trim(e.nombre || ' ' || COALESCE(e.apellido,'')),
    soi.comprado, soi.comprado_at, soi.nota_compra, soi.estado, soi.cantidad_comprada, soi.cantidad_recibida,
    soi.presentacion_id, p.nombre, soi.recibido_at
  FROM public.supply_consolidations c
  JOIN public.supply_orders so ON so.consolidation_id = c.id
  JOIN public.supply_order_items soi ON soi.order_id = so.id
  JOIN public.supply_items si ON si.id = soi.supply_item_id
  LEFT JOIN public.suppliers s ON s.id = si.supplier_id
  LEFT JOIN public.supply_item_presentations p ON p.id = soi.presentacion_id
  JOIN public.employees e ON e.id = so.employee_id
  WHERE (public.is_supply_buyer(auth.uid()) OR public.is_admin_or_hr(auth.uid()))
    AND c.created_at >= now() - interval '60 days'
  ORDER BY c.created_at DESC, 4, si.orden, so.sucursal;
$$;
GRANT EXECUTE ON FUNCTION public.get_buyer_supply_list() TO authenticated;