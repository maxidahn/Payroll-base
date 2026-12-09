
CREATE OR REPLACE FUNCTION public.can_generate_quotes(_user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.employees
    WHERE auth_user_id = _user_id
      AND activo = true
      AND COALESCE(portal_blocked, false) = false
      AND COALESCE(puede_generar_cotizaciones, false) = true
  );
$$;

DROP POLICY IF EXISTS "Admin HR view clientes"   ON public.cotizacion_clientes;
DROP POLICY IF EXISTS "Admin HR insert clientes" ON public.cotizacion_clientes;
DROP POLICY IF EXISTS "Admin HR update clientes" ON public.cotizacion_clientes;

CREATE POLICY "Quote users view clientes"   ON public.cotizacion_clientes
  FOR SELECT USING (is_admin_or_hr(auth.uid()) OR can_generate_quotes(auth.uid()));
CREATE POLICY "Quote users insert clientes" ON public.cotizacion_clientes
  FOR INSERT WITH CHECK (is_admin_or_hr(auth.uid()) OR can_generate_quotes(auth.uid()));
CREATE POLICY "Quote users update clientes" ON public.cotizacion_clientes
  FOR UPDATE USING (is_admin_or_hr(auth.uid()) OR can_generate_quotes(auth.uid()))
             WITH CHECK (is_admin_or_hr(auth.uid()) OR can_generate_quotes(auth.uid()));

DROP POLICY IF EXISTS "Admin HR view cotizaciones"   ON public.cotizaciones;
DROP POLICY IF EXISTS "Admin HR insert cotizaciones" ON public.cotizaciones;
DROP POLICY IF EXISTS "Admin HR update cotizaciones" ON public.cotizaciones;

CREATE POLICY "Quote users view cotizaciones"   ON public.cotizaciones
  FOR SELECT USING (is_admin_or_hr(auth.uid()) OR can_generate_quotes(auth.uid()));
CREATE POLICY "Quote users insert cotizaciones" ON public.cotizaciones
  FOR INSERT WITH CHECK (is_admin_or_hr(auth.uid()) OR can_generate_quotes(auth.uid()));
CREATE POLICY "Quote users update cotizaciones" ON public.cotizaciones
  FOR UPDATE USING (is_admin_or_hr(auth.uid()) OR can_generate_quotes(auth.uid()))
             WITH CHECK (is_admin_or_hr(auth.uid()) OR can_generate_quotes(auth.uid()));

DROP POLICY IF EXISTS "Admin HR view cot items"   ON public.cotizacion_items;
DROP POLICY IF EXISTS "Admin HR insert cot items" ON public.cotizacion_items;
DROP POLICY IF EXISTS "Admin HR update cot items" ON public.cotizacion_items;
DROP POLICY IF EXISTS "Admin HR delete cot items" ON public.cotizacion_items;

CREATE POLICY "Quote users view cot items"   ON public.cotizacion_items
  FOR SELECT USING (is_admin_or_hr(auth.uid()) OR can_generate_quotes(auth.uid()));
CREATE POLICY "Quote users insert cot items" ON public.cotizacion_items
  FOR INSERT WITH CHECK (is_admin_or_hr(auth.uid()) OR can_generate_quotes(auth.uid()));
CREATE POLICY "Quote users update cot items" ON public.cotizacion_items
  FOR UPDATE USING (is_admin_or_hr(auth.uid()) OR can_generate_quotes(auth.uid()))
             WITH CHECK (is_admin_or_hr(auth.uid()) OR can_generate_quotes(auth.uid()));
CREATE POLICY "Quote users delete cot items" ON public.cotizacion_items
  FOR DELETE USING (is_admin_or_hr(auth.uid()) OR can_generate_quotes(auth.uid()));
