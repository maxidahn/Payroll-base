-- Sin conexión a costeo: la aprobación y la anulación de tickets las hace el servidor con estas funciones.
CREATE OR REPLACE FUNCTION public.guard_purchase_ticket_state()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF auth.uid() IS NULL OR current_setting('app.ticket_servidor', true) = 'on' THEN RETURN NEW; END IF;
  IF OLD.estado = 'aprobado' THEN
    RAISE EXCEPTION 'Este ticket ya fue aprobado; no se puede editar.';
  END IF;
  NEW.aprobado_por := OLD.aprobado_por; NEW.aprobado_at := OLD.aprobado_at;
  IF NEW.estado IN ('aprobado','anulado') AND NEW.estado IS DISTINCT FROM OLD.estado THEN
    RAISE EXCEPTION 'Usa la acción de aprobar o anular.';
  END IF;
  IF NOT public.is_admin_or_hr(auth.uid()) THEN
    NEW.rechazo_nota := OLD.rechazo_nota;
    IF NEW.estado IS DISTINCT FROM OLD.estado AND NOT (NEW.estado IN ('borrador','por_aprobar') AND OLD.estado IN ('borrador','por_aprobar','rechazado')) THEN
      RAISE EXCEPTION 'No tienes permiso para cambiar el estado de este ticket.';
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.guard_purchase_ticket_deletion()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF OLD.estado = 'aprobado' THEN
    RAISE EXCEPTION 'Un ticket aprobado no se elimina. Anúlalo primero.';
  END IF;
  RETURN OLD;
END $$;

CREATE OR REPLACE FUNCTION public.aprobar_ticket_compra(p_ticket_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE n int;
BEGIN
  IF NOT public.is_admin_or_hr(auth.uid()) THEN RAISE EXCEPTION 'Solo admin o RRHH aprueban tickets'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.purchase_ticket_items WHERE ticket_id = p_ticket_id) THEN
    RAISE EXCEPTION 'El ticket no tiene renglones';
  END IF;
  PERFORM set_config('app.ticket_servidor', 'on', true);
  UPDATE public.purchase_tickets
     SET estado = 'aprobado', aprobado_por = auth.uid(), aprobado_at = now(), rechazo_nota = NULL
   WHERE id = p_ticket_id AND estado = 'por_aprobar';
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM set_config('app.ticket_servidor', 'off', true);
  IF n = 0 THEN RAISE EXCEPTION 'Solo se aprueban tickets por aprobar'; END IF;
END $$;

CREATE OR REPLACE FUNCTION public.anular_ticket_compra(p_ticket_id uuid, p_motivo text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE n int;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Solo un admin anula tickets'; END IF;
  IF length(trim(coalesce(p_motivo, ''))) < 3 THEN RAISE EXCEPTION 'Escribe el motivo'; END IF;
  PERFORM set_config('app.ticket_servidor', 'on', true);
  UPDATE public.purchase_tickets SET estado = 'anulado', rechazo_nota = left(trim(p_motivo), 500)
   WHERE id = p_ticket_id AND estado = 'aprobado';
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM set_config('app.ticket_servidor', 'off', true);
  IF n = 0 THEN RAISE EXCEPTION 'Solo se anulan tickets aprobados'; END IF;
END $$;

-- Las guardas quedan conectadas aunque falte alguna migración anterior.
DROP TRIGGER IF EXISTS trg_guard_purchase_ticket_state ON public.purchase_tickets;
CREATE TRIGGER trg_guard_purchase_ticket_state BEFORE UPDATE ON public.purchase_tickets
  FOR EACH ROW EXECUTE FUNCTION public.guard_purchase_ticket_state();
DROP TRIGGER IF EXISTS guard_purchase_ticket_deletion ON public.purchase_tickets;
CREATE TRIGGER guard_purchase_ticket_deletion BEFORE DELETE ON public.purchase_tickets
  FOR EACH ROW EXECUTE FUNCTION public.guard_purchase_ticket_deletion();

REVOKE ALL ON FUNCTION public.aprobar_ticket_compra(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.anular_ticket_compra(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aprobar_ticket_compra(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.anular_ticket_compra(uuid, text) TO authenticated;
