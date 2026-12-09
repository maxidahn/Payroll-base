CREATE OR REPLACE FUNCTION public.get_branch_team_dates()
RETURNS TABLE(id uuid, cumple_mes_dia text, fecha_ingreso date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT e.id, to_char(e.fecha_nacimiento, 'MM-DD'), e.fecha_ingreso
  FROM public.employees e
  WHERE e.activo = true
    AND public.is_branch_leader_of(auth.uid(), e.id)
$$;
REVOKE ALL ON FUNCTION public.get_branch_team_dates() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_branch_team_dates() TO authenticated;