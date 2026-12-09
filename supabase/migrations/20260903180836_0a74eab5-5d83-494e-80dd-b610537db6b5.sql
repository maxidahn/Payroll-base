ALTER TABLE public.employees ADD COLUMN IF NOT EXISTS puede_cargar_compras BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE public.purchase_tickets (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  proveedor TEXT NOT NULL DEFAULT '',
  fecha_ticket DATE NOT NULL,
  total NUMERIC NOT NULL DEFAULT 0,
  sucursal TEXT NOT NULL,
  imagen_url TEXT,
  notas TEXT,
  raw_text TEXT,
  capturado_por UUID NOT NULL REFERENCES public.employees(id),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE TABLE public.purchase_ticket_items (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  ticket_id UUID NOT NULL REFERENCES public.purchase_tickets(id) ON DELETE CASCADE,
  descripcion TEXT NOT NULL,
  cantidad NUMERIC NOT NULL DEFAULT 1,
  importe NUMERIC NOT NULL DEFAULT 0,
  orden INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.purchase_tickets TO authenticated;
GRANT ALL ON public.purchase_tickets TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.purchase_ticket_items TO authenticated;
GRANT ALL ON public.purchase_ticket_items TO service_role;

ALTER TABLE public.purchase_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_ticket_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admin/HR gestionan tickets de compras"
ON public.purchase_tickets FOR ALL TO authenticated
USING (public.is_admin_or_hr((select auth.uid())))
WITH CHECK (public.is_admin_or_hr((select auth.uid())));

CREATE POLICY "Compras crea sus tickets"
ON public.purchase_tickets FOR INSERT TO authenticated
WITH CHECK (capturado_por IN (
  SELECT id FROM public.employees
  WHERE auth_user_id = (select auth.uid()) AND activo = true AND puede_cargar_compras = true
));

CREATE POLICY "Compras ve sus tickets"
ON public.purchase_tickets FOR SELECT TO authenticated
USING (capturado_por IN (
  SELECT id FROM public.employees WHERE auth_user_id = (select auth.uid())
));

CREATE POLICY "Compras edita sus tickets"
ON public.purchase_tickets FOR UPDATE TO authenticated
USING (capturado_por IN (
  SELECT id FROM public.employees
  WHERE auth_user_id = (select auth.uid()) AND puede_cargar_compras = true
))
WITH CHECK (capturado_por IN (
  SELECT id FROM public.employees
  WHERE auth_user_id = (select auth.uid()) AND puede_cargar_compras = true
));

CREATE POLICY "Admin/HR gestionan items de compras"
ON public.purchase_ticket_items FOR ALL TO authenticated
USING (public.is_admin_or_hr((select auth.uid())))
WITH CHECK (public.is_admin_or_hr((select auth.uid())));

CREATE POLICY "Compras gestiona items de sus tickets"
ON public.purchase_ticket_items FOR ALL TO authenticated
USING (ticket_id IN (
  SELECT t.id FROM public.purchase_tickets t
  JOIN public.employees e ON e.id = t.capturado_por
  WHERE e.auth_user_id = (select auth.uid())
))
WITH CHECK (ticket_id IN (
  SELECT t.id FROM public.purchase_tickets t
  JOIN public.employees e ON e.id = t.capturado_por
  WHERE e.auth_user_id = (select auth.uid()) AND e.puede_cargar_compras = true
));

CREATE INDEX idx_purchase_tickets_fecha ON public.purchase_tickets (fecha_ticket DESC);
CREATE INDEX idx_purchase_tickets_sucursal ON public.purchase_tickets (sucursal);
CREATE INDEX idx_purchase_tickets_capturado_por ON public.purchase_tickets (capturado_por);
CREATE INDEX idx_purchase_ticket_items_ticket ON public.purchase_ticket_items (ticket_id);

CREATE TRIGGER update_purchase_tickets_updated_at
BEFORE UPDATE ON public.purchase_tickets
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();