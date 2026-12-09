CREATE OR REPLACE FUNCTION public.get_provider_author_names()
RETURNS TABLE(provider_id uuid, author_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT p.id, COALESCE(
    (SELECT NULLIF(trim(concat_ws(' ', e.nombre, e.apellido)), '') FROM public.employees e WHERE e.auth_user_id = p.created_by LIMIT 1),
    (SELECT NULLIF(trim(r.nickname), '') FROM public.user_roles r WHERE r.user_id = p.created_by AND NULLIF(trim(r.nickname), '') IS NOT NULL ORDER BY r.id LIMIT 1),
    p.created_by_nombre
  )
  FROM public.service_providers p
  WHERE public.can_view_providers(auth.uid());
$$;
REVOKE ALL ON FUNCTION public.get_provider_author_names() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_provider_author_names() TO authenticated, service_role;