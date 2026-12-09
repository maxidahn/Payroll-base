-- Ficha de empresa: datos de marca de ESTA instalación. Una sola fila (id = 1).
CREATE TABLE IF NOT EXISTS public.empresa_config (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  nombre_comercial text NOT NULL DEFAULT '',
  razon_social text,
  rfc text,
  domicilio text,
  ciudad text,
  logo_claro_path text,
  logo_oscuro_path text,
  color_principal text CHECK (color_principal IS NULL OR color_principal ~ '^#[0-9a-fA-F]{6}$'),
  sitio_web text,
  remitente_nombre text,
  remitente_email text CHECK (remitente_email IS NULL OR remitente_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  dominio_app text,
  primeros_pasos_completos boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);
INSERT INTO public.empresa_config (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.empresa_config ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS empresa_config_lectura ON public.empresa_config;
CREATE POLICY empresa_config_lectura ON public.empresa_config FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS empresa_config_admin ON public.empresa_config;
CREATE POLICY empresa_config_admin ON public.empresa_config FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
REVOKE INSERT, DELETE, TRUNCATE ON public.empresa_config FROM authenticated, anon;

CREATE OR REPLACE FUNCTION public.touch_empresa_config()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  NEW.id := 1; NEW.updated_at := now(); NEW.updated_by := auth.uid();
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_touch_empresa_config ON public.empresa_config;
CREATE TRIGGER trg_touch_empresa_config BEFORE UPDATE ON public.empresa_config
  FOR EACH ROW EXECUTE FUNCTION public.touch_empresa_config();

-- Lo mínimo para pintar la pantalla de ingreso y los enlaces públicos antes de iniciar sesión.
CREATE OR REPLACE FUNCTION public.empresa_publica()
RETURNS TABLE (nombre_comercial text, logo_claro_path text, logo_oscuro_path text, color_principal text, sitio_web text, dominio_app text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT nombre_comercial, logo_claro_path, logo_oscuro_path, color_principal, sitio_web, dominio_app FROM public.empresa_config WHERE id = 1;
$$;
REVOKE ALL ON FUNCTION public.empresa_publica() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.empresa_publica() TO anon, authenticated;

-- Logos: lectura pública (aparecen en el ingreso y en los PDF), escritura solo admin.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('empresa-logos', 'empresa-logos', true, 2097152, ARRAY['image/png','image/jpeg','image/webp','image/svg+xml'])
ON CONFLICT (id) DO NOTHING;
DROP POLICY IF EXISTS empresa_logos_admin_insert ON storage.objects;
CREATE POLICY empresa_logos_admin_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'empresa-logos' AND public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS empresa_logos_admin_update ON storage.objects;
CREATE POLICY empresa_logos_admin_update ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'empresa-logos' AND public.has_role(auth.uid(), 'admin'))
  WITH CHECK (bucket_id = 'empresa-logos' AND public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS empresa_logos_admin_delete ON storage.objects;
CREATE POLICY empresa_logos_admin_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'empresa-logos' AND public.has_role(auth.uid(), 'admin'));
