CREATE POLICY "Public can view active sucursales"
ON public.sucursales
FOR SELECT
TO anon, authenticated
USING (activo = true);

GRANT SELECT ON public.sucursales TO anon;