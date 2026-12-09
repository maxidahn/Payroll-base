CREATE OR REPLACE FUNCTION public.require_ticket_number() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF public.normalize_ticket_number(NEW.numero_ticket) IS NULL THEN
    RAISE EXCEPTION 'Indica el número de ticket';
  END IF;
  IF EXISTS (SELECT 1 FROM public.purchase_tickets t WHERE t.id <> NEW.id
      AND t.fecha_ticket = NEW.fecha_ticket AND t.total = NEW.total
      AND upper(trim(t.proveedor)) = upper(trim(NEW.proveedor))) THEN
    RAISE EXCEPTION 'Este ticket ya fue cargado (mismo proveedor, fecha y total). Elimínalo primero si quieres volver a cargarlo.';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_require_ticket_number BEFORE INSERT ON public.purchase_tickets FOR EACH ROW EXECUTE FUNCTION public.require_ticket_number();