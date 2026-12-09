ALTER TABLE public.purchase_tickets ALTER COLUMN capturado_por DROP NOT NULL;
ALTER TABLE public.purchase_tickets ADD COLUMN IF NOT EXISTS capturado_por_user uuid;
ALTER TABLE public.supply_order_items ADD COLUMN IF NOT EXISTS stock_por_ticket uuid REFERENCES public.purchase_tickets(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_soi_stock_por_ticket ON public.supply_order_items(stock_por_ticket);
COMMENT ON COLUMN public.supply_order_items.stock_por_ticket IS 'Ticket whose stock push already covered this line; receiving it must not add stock again';
CREATE POLICY "Admin sube fotos de tickets" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'purchase_tickets' AND public.is_admin_or_hr(auth.uid()));