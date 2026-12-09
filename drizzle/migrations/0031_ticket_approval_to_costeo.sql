ALTER TABLE public.purchase_ticket_items
  ADD COLUMN IF NOT EXISTS costeo_articulo_id integer,
  ADD COLUMN IF NOT EXISTS costeo_relacionado_id integer,
  ADD COLUMN IF NOT EXISTS contenido numeric,
  ADD COLUMN IF NOT EXISTS no_es_insumo boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS reparto jsonb,
  ADD COLUMN IF NOT EXISTS costeo_estado text,
  ADD COLUMN IF NOT EXISTS costeo_mensaje text;

ALTER TABLE public.purchase_tickets
  ADD COLUMN IF NOT EXISTS estado text NOT NULL DEFAULT 'borrador',
  ADD COLUMN IF NOT EXISTS aprobado_por uuid,
  ADD COLUMN IF NOT EXISTS aprobado_at timestamptz,
  ADD COLUMN IF NOT EXISTS rechazo_nota text,
  ADD COLUMN IF NOT EXISTS costeo_documento_id integer,
  ADD COLUMN IF NOT EXISTS costeo_error text;

ALTER TABLE public.purchase_tickets ADD CONSTRAINT purchase_tickets_estado_check
  CHECK (estado IN ('borrador','por_aprobar','aprobado','rechazado','anulado'));
CREATE INDEX IF NOT EXISTS idx_purchase_tickets_estado ON public.purchase_tickets(estado);

CREATE OR REPLACE FUNCTION public.guard_purchase_ticket_state()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF; -- servidor (costeo-proxy)
  IF OLD.estado = 'aprobado' THEN
    RAISE EXCEPTION 'Este ticket ya fue aprobado y enviado a costeo; no se puede editar.';
  END IF;
  NEW.aprobado_por := OLD.aprobado_por; NEW.aprobado_at := OLD.aprobado_at;
  NEW.costeo_documento_id := OLD.costeo_documento_id;
  IF NEW.estado = 'aprobado' AND OLD.estado <> 'aprobado' THEN
    RAISE EXCEPTION 'Un ticket solo se aprueba cuando costeo lo recibe.';
  END IF;
  IF NOT public.is_admin_or_hr(auth.uid()) THEN
    NEW.rechazo_nota := OLD.rechazo_nota; NEW.costeo_error := OLD.costeo_error;
    IF NEW.estado IS DISTINCT FROM OLD.estado AND NOT (NEW.estado IN ('borrador','por_aprobar') AND OLD.estado IN ('borrador','por_aprobar','rechazado')) THEN
      RAISE EXCEPTION 'No tienes permiso para cambiar el estado de este ticket.';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_guard_purchase_ticket_state BEFORE UPDATE ON public.purchase_tickets
  FOR EACH ROW EXECUTE FUNCTION public.guard_purchase_ticket_state();

CREATE OR REPLACE FUNCTION public.guard_purchase_ticket_item_edit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE st text;
BEGIN
  IF auth.uid() IS NULL THEN RETURN COALESCE(NEW, OLD); END IF;
  SELECT estado INTO st FROM public.purchase_tickets WHERE id = COALESCE(NEW.ticket_id, OLD.ticket_id);
  IF st = 'aprobado' THEN RAISE EXCEPTION 'Este ticket ya fue aprobado; no se puede editar.'; END IF;
  IF TG_OP = 'UPDATE' THEN NEW.costeo_estado := OLD.costeo_estado; NEW.costeo_mensaje := OLD.costeo_mensaje; END IF;
  RETURN COALESCE(NEW, OLD);
END $$;
CREATE TRIGGER trg_guard_purchase_ticket_item_edit BEFORE INSERT OR UPDATE OR DELETE ON public.purchase_ticket_items
  FOR EACH ROW EXECUTE FUNCTION public.guard_purchase_ticket_item_edit();

CREATE OR REPLACE FUNCTION public.guard_purchase_ticket_deletion()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF OLD.estado = 'aprobado' OR OLD.inventario_enviado_at IS NOT NULL THEN
    RAISE EXCEPTION 'Este ticket ya entró a costeo. Anúlalo en costeo antes de eliminarlo.';
  END IF;
  RETURN OLD;
END $$;

-- El trigger de items no debe bloquear el borrado en cascada de un ticket anulado/borrador
CREATE OR REPLACE FUNCTION public.mark_supply_received(p_line_id uuid, p_cantidad numeric)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_emp uuid; v_owner uuid; n int;
BEGIN
  IF p_cantidad IS NULL OR p_cantidad < 0 OR p_cantidad > 100000 THEN RAISE EXCEPTION 'Cantidad inválida'; END IF;
  SELECT o.employee_id INTO v_owner FROM public.supply_order_items i JOIN public.supply_orders o ON o.id = i.order_id WHERE i.id = p_line_id;
  IF v_owner IS NULL THEN RAISE EXCEPTION 'Renglón no encontrado'; END IF;
  SELECT id INTO v_emp FROM public.employees WHERE auth_user_id = auth.uid() AND activo AND NOT portal_blocked LIMIT 1;
  IF NOT (public.is_admin_or_hr(auth.uid()) OR v_emp = v_owner OR public.is_branch_leader_of(auth.uid(), v_owner)) THEN
    RAISE EXCEPTION 'Solo quien pidió puede marcarlo como recibido';
  END IF;
  UPDATE public.supply_order_items SET estado = 'recibido', recibido_at = now(), recibido_por = v_emp, cantidad_recibida = p_cantidad
  WHERE id = p_line_id AND estado = 'en_transito';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n = 0 THEN RAISE EXCEPTION 'Este insumo no está en tránsito o ya se recibió'; END IF;
END $$;
GRANT EXECUTE ON FUNCTION public.mark_supply_received(uuid, numeric) TO authenticated;