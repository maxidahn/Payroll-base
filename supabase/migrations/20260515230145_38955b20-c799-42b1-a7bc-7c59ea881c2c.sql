DROP POLICY IF EXISTS "Admin HR view menu" ON public.menu_items;

CREATE POLICY "Quote users view menu"
ON public.menu_items
FOR SELECT
USING (is_admin_or_hr(auth.uid()) OR can_generate_quotes(auth.uid()));