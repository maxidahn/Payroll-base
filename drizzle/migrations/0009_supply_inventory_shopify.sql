ALTER TABLE public.supply_items ADD COLUMN IF NOT EXISTS shopify_sku text;
ALTER TABLE public.sucursales ADD COLUMN IF NOT EXISTS shopify_location_id text;

CREATE TABLE public.supply_inventory (
  supply_item_id uuid NOT NULL REFERENCES public.supply_items(id) ON DELETE CASCADE,
  sucursal text NOT NULL,
  stock numeric,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (supply_item_id, sucursal)
);
GRANT SELECT ON public.supply_inventory TO authenticated;
GRANT ALL ON public.supply_inventory TO service_role;
ALTER TABLE public.supply_inventory ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin/HR read inventory" ON public.supply_inventory FOR SELECT TO authenticated USING (public.is_admin_or_hr(auth.uid()));

CREATE TABLE public.supply_item_minimums (
  supply_item_id uuid NOT NULL REFERENCES public.supply_items(id) ON DELETE CASCADE,
  sucursal text NOT NULL,
  minimo numeric NOT NULL DEFAULT 0 CHECK (minimo >= 0),
  PRIMARY KEY (supply_item_id, sucursal)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.supply_item_minimums TO authenticated;
GRANT ALL ON public.supply_item_minimums TO service_role;
ALTER TABLE public.supply_item_minimums ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin/HR manage minimums" ON public.supply_item_minimums FOR ALL TO authenticated
  USING (public.is_admin_or_hr(auth.uid())) WITH CHECK (public.is_admin_or_hr(auth.uid()));

CREATE TABLE public.supply_inventory_sync_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  status text NOT NULL DEFAULT 'running',
  items_updated integer NOT NULL DEFAULT 0,
  error text
);
GRANT SELECT ON public.supply_inventory_sync_log TO authenticated;
GRANT ALL ON public.supply_inventory_sync_log TO service_role;
ALTER TABLE public.supply_inventory_sync_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin/HR read sync log" ON public.supply_inventory_sync_log FOR SELECT TO authenticated USING (public.is_admin_or_hr(auth.uid()));

CREATE OR REPLACE FUNCTION public.get_buyer_inventory()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE result jsonb;
BEGIN
  IF NOT (public.is_supply_buyer(auth.uid()) OR public.is_admin_or_hr(auth.uid())) THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;
  SELECT jsonb_build_object(
    'last_sync', (SELECT to_jsonb(l) FROM (SELECT finished_at, started_at, status, error FROM supply_inventory_sync_log ORDER BY started_at DESC LIMIT 1) l),
    'sucursales', (SELECT coalesce(jsonb_agg(nombre ORDER BY nombre), '[]') FROM sucursales WHERE activo),
    'rows', (SELECT coalesce(jsonb_agg(r), '[]') FROM (
      SELECT si.id AS supply_item_id, si.nombre AS insumo, si.shopify_sku, coalesce(sp.nombre,'Sin proveedor') AS proveedor,
             s.nombre AS sucursal, inv.stock, inv.updated_at AS stock_at, m.minimo,
             (SELECT coalesce(jsonb_agg(x), '[]') FROM (
                SELECT o.submitted_at AS fecha, oi.cantidad, oi.unidad, trim(e.nombre||' '||coalesce(e.apellido,'')) AS solicitante
                FROM supply_order_items oi JOIN supply_orders o ON o.id=oi.order_id JOIN employees e ON e.id=o.employee_id
                WHERE oi.supply_item_id=si.id AND o.sucursal=s.nombre AND o.submitted_at IS NOT NULL
                ORDER BY o.submitted_at DESC LIMIT 3) x) AS ultimos_pedidos
      FROM supply_items si CROSS JOIN sucursales s
      LEFT JOIN suppliers sp ON sp.id=si.supplier_id
      LEFT JOIN supply_inventory inv ON inv.supply_item_id=si.id AND inv.sucursal=s.nombre
      LEFT JOIN supply_item_minimums m ON m.supply_item_id=si.id AND m.sucursal=s.nombre
      WHERE si.activo AND s.activo) r)
  ) INTO result;
  RETURN result;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.get_buyer_inventory() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_buyer_inventory() TO authenticated;