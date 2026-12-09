ALTER POLICY club_internal_storage_isolation ON storage.objects USING (bucket_id NOT IN ('absence_documents','company_documents','contratos_firmados','employee_avatars','identificaciones','liquidaciones','purchase_tickets','announcement_images') OR public.is_internal_user(auth.uid())) WITH CHECK (bucket_id NOT IN ('absence_documents','company_documents','contratos_firmados','employee_avatars','identificaciones','liquidaciones','purchase_tickets','announcement_images') OR public.is_internal_user(auth.uid()));
ALTER POLICY "Anyone can view announcement images" ON storage.objects USING (bucket_id = 'announcement_images' AND public.is_internal_user(auth.uid()));
ALTER POLICY "Public can read feedback images" ON storage.objects USING (bucket_id = 'feedback_images' AND public.has_role(auth.uid(),'admin'));
REVOKE SELECT ON public.club_branches FROM anon, authenticated;
GRANT SELECT (id,nombre,activo,created_at) ON public.club_branches TO anon, authenticated;
GRANT ALL ON public.club_branches TO service_role;
CREATE OR REPLACE FUNCTION public.get_stamp_branches() RETURNS TABLE(id uuid,nombre text,qr_token text,activo boolean) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT b.id,b.nombre,b.qr_token,b.activo FROM public.club_branches b WHERE b.activo AND (public.has_role(auth.uid(),'admin') OR b.nombre = public.current_leader_sucursal()) ORDER BY b.nombre $$;
REVOKE ALL ON FUNCTION public.get_stamp_branches() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_stamp_branches() TO authenticated,service_role;