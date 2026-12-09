CREATE OR REPLACE FUNCTION public.get_reviewer_names(_ids uuid[])
RETURNS TABLE(user_id uuid, nombre text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = 'public'
AS $$
  SELECT i AS user_id,
    COALESCE(
      e.nombre,
      r.nombre,
      'Administrador'
    ) AS nombre
  FROM unnest(_ids) AS i
  LEFT JOIN LATERAL (
    SELECT NULLIF(trim(concat_ws(' ', e2.nombre, e2.apellido)), '') AS nombre
    FROM public.employees e2
    WHERE e2.auth_user_id = i
    ORDER BY e2.activo DESC NULLS LAST, e2.created_at
    LIMIT 1
  ) e ON true
  LEFT JOIN LATERAL (
    SELECT NULLIF(trim(ur.nickname), '') AS nombre
    FROM public.user_roles ur
    WHERE ur.user_id = i AND NULLIF(trim(ur.nickname), '') IS NOT NULL
    ORDER BY ur.id
    LIMIT 1
  ) r ON true;
$$;

REVOKE EXECUTE ON FUNCTION public.get_reviewer_names(uuid[]) FROM anon;
GRANT EXECUTE ON FUNCTION public.get_reviewer_names(uuid[]) TO authenticated, service_role;