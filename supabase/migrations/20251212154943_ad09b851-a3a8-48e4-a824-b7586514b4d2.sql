-- Eliminar políticas actuales de INSERT y UPDATE para sucursales
DROP POLICY IF EXISTS "Admin and HR can insert sucursales" ON public.sucursales;
DROP POLICY IF EXISTS "Admin and HR can update sucursales" ON public.sucursales;

-- Crear nuevas políticas solo para Admin en sucursales
CREATE POLICY "Admin can insert sucursales" ON public.sucursales
  FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admin can update sucursales" ON public.sucursales
  FOR UPDATE USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Eliminar políticas actuales de INSERT y UPDATE para tipos_contratacion
DROP POLICY IF EXISTS "Admin and HR can insert tipos_contratacion" ON public.tipos_contratacion;
DROP POLICY IF EXISTS "Admin and HR can update tipos_contratacion" ON public.tipos_contratacion;

-- Crear nuevas políticas solo para Admin en tipos_contratacion
CREATE POLICY "Admin can insert tipos_contratacion" ON public.tipos_contratacion
  FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admin can update tipos_contratacion" ON public.tipos_contratacion
  FOR UPDATE USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));