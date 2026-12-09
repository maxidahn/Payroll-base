ALTER TABLE public.purchase_tickets ADD COLUMN IF NOT EXISTS es_gasto_general BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE public.purchase_ticket_allocations (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  ticket_id UUID NOT NULL REFERENCES public.purchase_tickets(id) ON DELETE CASCADE,
  sucursal TEXT NOT NULL,
  porcentaje NUMERIC NOT NULL DEFAULT 0,
  importe NUMERIC NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.purchase_ticket_allocations TO authenticated;
GRANT ALL ON public.purchase_ticket_allocations TO service_role;

ALTER TABLE public.purchase_ticket_allocations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage allocations"
ON public.purchase_ticket_allocations FOR ALL TO authenticated
USING (public.is_admin_or_hr(auth.uid()))
WITH CHECK (public.is_admin_or_hr(auth.uid()));

CREATE POLICY "Owners view their allocations"
ON public.purchase_ticket_allocations FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.purchase_tickets t
  JOIN public.employees e ON e.id = t.capturado_por
  WHERE t.id = purchase_ticket_allocations.ticket_id
    AND e.auth_user_id = auth.uid()
));

CREATE POLICY "Owners create their allocations"
ON public.purchase_ticket_allocations FOR INSERT TO authenticated
WITH CHECK (EXISTS (
  SELECT 1 FROM public.purchase_tickets t
  JOIN public.employees e ON e.id = t.capturado_por
  WHERE t.id = purchase_ticket_allocations.ticket_id
    AND e.auth_user_id = auth.uid()
    AND COALESCE(e.puede_cargar_compras, false) = true
));

CREATE INDEX idx_pta_ticket ON public.purchase_ticket_allocations(ticket_id);
CREATE INDEX idx_pta_sucursal ON public.purchase_ticket_allocations(sucursal);