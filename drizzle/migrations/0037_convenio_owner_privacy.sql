DROP POLICY IF EXISTS convenio_firmas_read ON public.convenio_firmas;
CREATE POLICY convenio_firmas_read ON public.convenio_firmas FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'::public.app_role));
DROP POLICY IF EXISTS convenio_historial_read ON public.convenio_historial;
CREATE POLICY convenio_historial_read ON public.convenio_historial FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'::public.app_role));
CREATE OR REPLACE FUNCTION public.is_internal_user(_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role IN ('admin','hr'))
      OR EXISTS (SELECT 1 FROM public.user_roles r JOIN public.employees e ON e.auth_user_id=r.user_id
                 WHERE r.user_id=_user_id AND r.role='employee' AND e.activo AND NOT COALESCE(e.portal_blocked,false))
$$;