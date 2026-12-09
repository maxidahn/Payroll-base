-- Create table for branches
CREATE TABLE IF NOT EXISTS public.sucursales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre text NOT NULL UNIQUE,
  direccion text,
  telefono text,
  activo boolean DEFAULT true,
  created_at timestamp with time zone DEFAULT now()
);

-- Create table for contract types
CREATE TABLE IF NOT EXISTS public.tipos_contratacion (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre text NOT NULL UNIQUE,
  descripcion text,
  activo boolean DEFAULT true,
  created_at timestamp with time zone DEFAULT now()
);

-- Create table for app settings
CREATE TABLE IF NOT EXISTS public.configuraciones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clave text NOT NULL UNIQUE,
  valor text NOT NULL,
  descripcion text,
  updated_at timestamp with time zone DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.sucursales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tipos_contratacion ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.configuraciones ENABLE ROW LEVEL SECURITY;

-- Create policies for sucursales
CREATE POLICY "Admin and HR can view all sucursales"
ON public.sucursales FOR SELECT
TO authenticated
USING (is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin and HR can insert sucursales"
ON public.sucursales FOR INSERT
TO authenticated
WITH CHECK (is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin and HR can update sucursales"
ON public.sucursales FOR UPDATE
TO authenticated
USING (is_admin_or_hr(auth.uid()))
WITH CHECK (is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin can delete sucursales"
ON public.sucursales FOR DELETE
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

-- Create policies for tipos_contratacion
CREATE POLICY "Admin and HR can view all tipos_contratacion"
ON public.tipos_contratacion FOR SELECT
TO authenticated
USING (is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin and HR can insert tipos_contratacion"
ON public.tipos_contratacion FOR INSERT
TO authenticated
WITH CHECK (is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin and HR can update tipos_contratacion"
ON public.tipos_contratacion FOR UPDATE
TO authenticated
USING (is_admin_or_hr(auth.uid()))
WITH CHECK (is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin can delete tipos_contratacion"
ON public.tipos_contratacion FOR DELETE
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

-- Create policies for configuraciones
CREATE POLICY "Admin and HR can view all configuraciones"
ON public.configuraciones FOR SELECT
TO authenticated
USING (is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin can manage configuraciones"
ON public.configuraciones FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Insert default data
-- Producto base: la instalación arranca sin sucursales (se cargan en Primeros pasos).

INSERT INTO public.tipos_contratacion (nombre, descripcion, activo) VALUES
  ('Tiempo Completo', 'Contrato de tiempo completo', true),
  ('Medio Tiempo', 'Contrato de medio tiempo', true),
  ('Por Proyecto', 'Contrato por proyecto específico', true),
  ('Temporal', 'Contrato temporal', true)
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO public.configuraciones (clave, valor, descripcion) VALUES
  ('employee_view_mode', 'table', 'Modo de visualización de empleados: table, cards, compact')
ON CONFLICT (clave) DO NOTHING;