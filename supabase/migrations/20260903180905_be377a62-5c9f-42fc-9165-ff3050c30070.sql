CREATE POLICY "Compras sube fotos de tickets"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'purchase_tickets'
  AND EXISTS (
    SELECT 1 FROM public.employees e
    WHERE e.auth_user_id = (select auth.uid()) AND e.activo = true AND e.puede_cargar_compras = true
  )
);

CREATE POLICY "Ver fotos de tickets de compras"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'purchase_tickets'
  AND (
    public.is_admin_or_hr((select auth.uid()))
    OR EXISTS (
      SELECT 1 FROM public.employees e
      WHERE e.auth_user_id = (select auth.uid()) AND e.puede_cargar_compras = true
    )
  )
);

CREATE POLICY "Admin elimina fotos de tickets"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'purchase_tickets' AND public.is_admin_or_hr((select auth.uid())));