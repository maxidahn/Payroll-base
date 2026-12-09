REVOKE SELECT ON public.supply_item_presentations FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, supply_item_id, nombre, marca, factor_base, revisada, activo, created_by, created_at) ON public.supply_item_presentations TO authenticated;
GRANT ALL ON public.supply_item_presentations TO service_role;
CREATE OR REPLACE FUNCTION public.get_supply_presentation_prices()
RETURNS TABLE(id uuid, precio numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Precios disponibles solo para administradores' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY SELECT p.id, p.precio FROM public.supply_item_presentations p;
END;
$$;
REVOKE ALL ON FUNCTION public.get_supply_presentation_prices() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_supply_presentation_prices() TO authenticated, service_role;