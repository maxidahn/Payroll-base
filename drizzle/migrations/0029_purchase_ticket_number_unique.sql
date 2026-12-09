ALTER TABLE public.purchase_tickets ADD COLUMN numero_ticket text;
CREATE OR REPLACE FUNCTION public.normalize_ticket_number(p text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT NULLIF(ltrim(regexp_replace(upper(coalesce(p,'')), '[^A-Z0-9]', '', 'g'), '0'), '')
$$;
CREATE UNIQUE INDEX purchase_tickets_numero_fecha_uniq ON public.purchase_tickets (public.normalize_ticket_number(numero_ticket), fecha_ticket) WHERE public.normalize_ticket_number(numero_ticket) IS NOT NULL;
CREATE OR REPLACE FUNCTION public.find_duplicate_purchase_ticket(p_numero text, p_fecha date)
RETURNS TABLE(id uuid, proveedor text, fecha_ticket date, total numeric, created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT t.id, t.proveedor, t.fecha_ticket, t.total, t.created_at FROM public.purchase_tickets t
  WHERE auth.uid() IS NOT NULL AND public.normalize_ticket_number(p_numero) IS NOT NULL
    AND public.normalize_ticket_number(t.numero_ticket) = public.normalize_ticket_number(p_numero)
    AND (p_fecha IS NULL OR t.fecha_ticket = p_fecha)
  LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.find_duplicate_purchase_ticket(text, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.find_duplicate_purchase_ticket(text, date) TO authenticated;