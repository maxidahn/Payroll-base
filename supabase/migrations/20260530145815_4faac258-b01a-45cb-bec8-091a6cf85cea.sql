
-- Tabla de comentarios (quejas/sugerencias) públicos
CREATE TABLE public.feedback_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre text,
  telefono text,
  sucursal text NOT NULL,
  comentario text NOT NULL,
  imagen_url text,
  leido boolean NOT NULL DEFAULT false,
  leido_por uuid,
  leido_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT feedback_comentario_max CHECK (char_length(comentario) <= 500 AND char_length(comentario) >= 1),
  CONSTRAINT feedback_nombre_max CHECK (nombre IS NULL OR char_length(nombre) <= 100),
  CONSTRAINT feedback_telefono_max CHECK (telefono IS NULL OR char_length(telefono) <= 30)
);

GRANT INSERT ON public.feedback_comments TO anon;
GRANT INSERT ON public.feedback_comments TO authenticated;
GRANT SELECT, UPDATE, DELETE ON public.feedback_comments TO authenticated;
GRANT ALL ON public.feedback_comments TO service_role;

ALTER TABLE public.feedback_comments ENABLE ROW LEVEL SECURITY;

-- Cualquiera (anon o auth) puede insertar comentarios desde el QR público
CREATE POLICY "Public can insert feedback"
ON public.feedback_comments
FOR INSERT
TO anon, authenticated
WITH CHECK (
  leido = false
  AND leido_por IS NULL
  AND leido_at IS NULL
);

-- Solo Admin puede ver, actualizar y borrar
CREATE POLICY "Admin can view feedback"
ON public.feedback_comments
FOR SELECT
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admin can update feedback"
ON public.feedback_comments
FOR UPDATE
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admin can delete feedback"
ON public.feedback_comments
FOR DELETE
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE INDEX idx_feedback_created_at ON public.feedback_comments (created_at DESC);
CREATE INDEX idx_feedback_leido ON public.feedback_comments (leido) WHERE leido = false;

-- Storage bucket público para imágenes adjuntas
INSERT INTO storage.buckets (id, name, public)
VALUES ('feedback_images', 'feedback_images', true)
ON CONFLICT (id) DO NOTHING;

-- Cualquiera puede subir imágenes a este bucket (necesario para clientes sin login)
CREATE POLICY "Public can upload feedback images"
ON storage.objects
FOR INSERT
TO anon, authenticated
WITH CHECK (bucket_id = 'feedback_images');

-- Cualquiera puede leer las imágenes (bucket público)
CREATE POLICY "Public can read feedback images"
ON storage.objects
FOR SELECT
TO anon, authenticated
USING (bucket_id = 'feedback_images');

-- Solo Admin puede borrar imágenes
CREATE POLICY "Admin can delete feedback images"
ON storage.objects
FOR DELETE
TO authenticated
USING (bucket_id = 'feedback_images' AND has_role(auth.uid(), 'admin'::app_role));
