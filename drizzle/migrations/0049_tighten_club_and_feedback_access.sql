DROP POLICY IF EXISTS "club_branches_read" ON public.club_branches;
REVOKE SELECT ON public.club_branches FROM anon, authenticated;
GRANT SELECT (id, nombre, activo, created_at) ON public.club_branches TO authenticated;
CREATE POLICY "club_branches_read" ON public.club_branches FOR SELECT TO authenticated
  USING (activo OR public.has_role(auth.uid(),'admin'));

DROP POLICY IF EXISTS "club_settings_read" ON public.club_settings;
REVOKE SELECT ON public.club_settings FROM anon;
CREATE POLICY "club_settings_read" ON public.club_settings FOR SELECT TO authenticated
  USING (public.current_club_customer_id() IS NOT NULL OR public.is_admin_or_hr(auth.uid()));

DROP POLICY IF EXISTS "club_banners_read" ON public.club_banners;
REVOKE SELECT ON public.club_banners FROM anon;
CREATE POLICY "club_banners_read" ON public.club_banners FOR SELECT TO authenticated
  USING ((activo AND public.current_club_customer_id() IS NOT NULL) OR public.is_admin_or_hr(auth.uid()));

DROP POLICY IF EXISTS "Public can upload feedback images" ON storage.objects;
CREATE POLICY "Public can upload feedback images" ON storage.objects FOR INSERT TO anon, authenticated
  WITH CHECK (
    bucket_id = 'feedback_images'
    AND array_length(storage.foldername(name),1) = 1
    AND (storage.foldername(name))[1] IN (SELECT id::text FROM public.sucursales WHERE activo = true)
    AND storage.filename(name) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
  );

CREATE OR REPLACE FUNCTION public.get_user_email(_user_id uuid)
 RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$ BEGIN
  IF auth.uid() IS NULL THEN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'No autorizado'; END IF;
  ELSIF _user_id IS DISTINCT FROM auth.uid() AND NOT public.is_admin_or_hr(auth.uid()) THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;
  RETURN (SELECT email FROM auth.users WHERE id=_user_id);
END $function$;