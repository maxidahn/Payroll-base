ALTER TABLE public.purchase_tickets ADD COLUMN IF NOT EXISTS inventario_enviado_at timestamptz;

CREATE TABLE public.inventory_ticket_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.purchase_tickets(id) ON DELETE CASCADE,
  ticket_item_id uuid,
  supply_item_id uuid NOT NULL REFERENCES public.supply_items(id),
  sucursal text NOT NULL,
  cantidad numeric NOT NULL CHECK (cantidad > 0),
  shopify_location_id text,
  ok boolean NOT NULL DEFAULT false,
  shopify_result text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.inventory_ticket_movements TO authenticated;
GRANT ALL ON public.inventory_ticket_movements TO service_role;
ALTER TABLE public.inventory_ticket_movements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Ver movimientos propios o admin" ON public.inventory_ticket_movements FOR SELECT TO authenticated
USING (public.is_admin_or_hr(auth.uid()) OR created_by = auth.uid());

-- Solo la función de servidor marca el envío
CREATE OR REPLACE FUNCTION public.protect_inventario_enviado()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF auth.uid() IS NOT NULL THEN NEW.inventario_enviado_at := OLD.inventario_enviado_at; END IF;
  RETURN NEW;
END; $$;
REVOKE EXECUTE ON FUNCTION public.protect_inventario_enviado() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_protect_inventario_enviado BEFORE UPDATE ON public.purchase_tickets
FOR EACH ROW EXECUTE FUNCTION public.protect_inventario_enviado();