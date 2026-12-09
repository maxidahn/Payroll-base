CREATE OR REPLACE FUNCTION public.is_compras_user(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role='compras') $$;

-- Restrictive isolation: allow compras users only on purchase tables/bucket
DROP POLICY IF EXISTS club_internal_isolation ON public.purchase_tickets;
CREATE POLICY club_internal_isolation ON public.purchase_tickets AS RESTRICTIVE FOR ALL TO authenticated
  USING (public.is_internal_user(auth.uid()) OR public.is_compras_user(auth.uid()))
  WITH CHECK (public.is_internal_user(auth.uid()) OR public.is_compras_user(auth.uid()));
DROP POLICY IF EXISTS club_internal_isolation ON public.purchase_ticket_items;
CREATE POLICY club_internal_isolation ON public.purchase_ticket_items AS RESTRICTIVE FOR ALL TO authenticated
  USING (public.is_internal_user(auth.uid()) OR public.is_compras_user(auth.uid()))
  WITH CHECK (public.is_internal_user(auth.uid()) OR public.is_compras_user(auth.uid()));
DROP POLICY IF EXISTS club_internal_isolation ON public.purchase_ticket_allocations;
CREATE POLICY club_internal_isolation ON public.purchase_ticket_allocations AS RESTRICTIVE FOR ALL TO authenticated
  USING (public.is_internal_user(auth.uid()) OR public.is_compras_user(auth.uid()))
  WITH CHECK (public.is_internal_user(auth.uid()) OR public.is_compras_user(auth.uid()));

DROP POLICY IF EXISTS club_internal_storage_isolation ON storage.objects;
CREATE POLICY club_internal_storage_isolation ON storage.objects AS RESTRICTIVE FOR ALL TO authenticated
  USING ((bucket_id <> ALL (ARRAY['absence_documents','company_documents','contratos_firmados','employee_avatars','identificaciones','liquidaciones','purchase_tickets','announcement_images'])) OR public.is_internal_user(auth.uid()) OR (bucket_id='purchase_tickets' AND public.is_compras_user(auth.uid())))
  WITH CHECK ((bucket_id <> ALL (ARRAY['absence_documents','company_documents','contratos_firmados','employee_avatars','identificaciones','liquidaciones','purchase_tickets','announcement_images'])) OR public.is_internal_user(auth.uid()) OR (bucket_id='purchase_tickets' AND public.is_compras_user(auth.uid())));

-- Own tickets only (by capturado_por_user), no employee record needed
CREATE POLICY "Rol compras ve sus tickets" ON public.purchase_tickets FOR SELECT TO authenticated
  USING (public.is_compras_user(auth.uid()) AND capturado_por_user = auth.uid());
CREATE POLICY "Rol compras crea sus tickets" ON public.purchase_tickets FOR INSERT TO authenticated
  WITH CHECK (public.is_compras_user(auth.uid()) AND capturado_por_user = auth.uid() AND capturado_por IS NULL);
CREATE POLICY "Rol compras edita sus tickets" ON public.purchase_tickets FOR UPDATE TO authenticated
  USING (public.is_compras_user(auth.uid()) AND capturado_por_user = auth.uid())
  WITH CHECK (public.is_compras_user(auth.uid()) AND capturado_por_user = auth.uid() AND capturado_por IS NULL);

CREATE POLICY "Rol compras gestiona items" ON public.purchase_ticket_items FOR ALL TO authenticated
  USING (public.is_compras_user(auth.uid()) AND ticket_id IN (SELECT id FROM public.purchase_tickets WHERE capturado_por_user = auth.uid()))
  WITH CHECK (public.is_compras_user(auth.uid()) AND ticket_id IN (SELECT id FROM public.purchase_tickets WHERE capturado_por_user = auth.uid()));
CREATE POLICY "Rol compras gestiona reparto" ON public.purchase_ticket_allocations FOR ALL TO authenticated
  USING (public.is_compras_user(auth.uid()) AND ticket_id IN (SELECT id FROM public.purchase_tickets WHERE capturado_por_user = auth.uid()))
  WITH CHECK (public.is_compras_user(auth.uid()) AND ticket_id IN (SELECT id FROM public.purchase_tickets WHERE capturado_por_user = auth.uid()));

CREATE POLICY "Rol compras sube fotos" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id='purchase_tickets' AND public.is_compras_user(auth.uid()) AND (storage.foldername(name))[1]='compras' AND (storage.foldername(name))[2]=auth.uid()::text);
CREATE POLICY "Rol compras ve sus fotos" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id='purchase_tickets' AND public.is_compras_user(auth.uid()) AND (storage.foldername(name))[1]='compras' AND (storage.foldername(name))[2]=auth.uid()::text);
CREATE POLICY "Rol compras borra sus fotos" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id='purchase_tickets' AND public.is_compras_user(auth.uid()) AND (storage.foldername(name))[1]='compras' AND (storage.foldername(name))[2]=auth.uid()::text);

CREATE OR REPLACE FUNCTION public.is_supply_buyer(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT EXISTS (SELECT 1 FROM public.employees WHERE auth_user_id = _user_id AND activo = true
    AND COALESCE(portal_blocked,false) = false AND puede_comprar_insumos = true)
  OR public.is_compras_user(_user_id);
$$;

CREATE OR REPLACE FUNCTION public.find_duplicate_purchase_ticket(p_numero text, p_fecha date)
 RETURNS TABLE(id uuid, proveedor text, fecha_ticket date, total numeric, created_at timestamp with time zone)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT t.id,t.proveedor,t.fecha_ticket,t.total,t.created_at FROM public.purchase_tickets t WHERE (public.is_internal_user(auth.uid()) OR public.is_compras_user(auth.uid())) AND public.normalize_ticket_number(p_numero) IS NOT NULL AND public.normalize_ticket_number(t.numero_ticket)=public.normalize_ticket_number(p_numero) AND (p_fecha IS NULL OR t.fecha_ticket=p_fecha) LIMIT 1 $$;

CREATE OR REPLACE FUNCTION public.delete_purchase_ticket_complete(p_ticket_id uuid)
 RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$ DECLARE t public.purchase_tickets; BEGIN SELECT * INTO t FROM public.purchase_tickets WHERE id=p_ticket_id FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Ticket no encontrado'; END IF; IF auth.uid() IS NULL OR NOT (public.is_admin_or_hr(auth.uid()) OR (public.is_compras_user(auth.uid()) AND t.capturado_por_user=auth.uid()) OR EXISTS (SELECT 1 FROM public.employees e WHERE e.id=t.capturado_por AND e.auth_user_id=auth.uid() AND e.activo=true AND NOT e.portal_blocked AND e.puede_cargar_compras=true)) THEN RAISE EXCEPTION 'No tienes permiso para eliminar este ticket'; END IF; DELETE FROM public.purchase_tickets WHERE id=p_ticket_id; RETURN t.imagen_url; END; $$;