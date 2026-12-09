
-- Categoría como texto libre para permitir edición desde Settings
CREATE TABLE public.kudos (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  from_employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  to_employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  message TEXT NOT NULL CHECK (char_length(message) BETWEEN 1 AND 200),
  notify_manager BOOLEAN NOT NULL DEFAULT true,
  hidden BOOLEAN NOT NULL DEFAULT false,
  hidden_by UUID REFERENCES auth.users(id),
  hidden_reason TEXT,
  hidden_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT kudos_no_self CHECK (from_employee_id <> to_employee_id)
);

CREATE INDEX kudos_to_created_idx ON public.kudos (to_employee_id, created_at DESC);
CREATE INDEX kudos_from_created_idx ON public.kudos (from_employee_id, created_at DESC);
CREATE INDEX kudos_created_idx ON public.kudos (created_at DESC) WHERE hidden = false;

GRANT SELECT, INSERT ON public.kudos TO authenticated;
GRANT ALL ON public.kudos TO service_role;

ALTER TABLE public.kudos ENABLE ROW LEVEL SECURITY;

-- Todos los empleados autenticados pueden ver kudos no ocultos
CREATE POLICY "Authenticated can view visible kudos"
  ON public.kudos FOR SELECT
  TO authenticated
  USING (hidden = false);

-- Admin/HR puede ver todos (incluyendo ocultos)
CREATE POLICY "Admin/HR can view all kudos"
  ON public.kudos FOR SELECT
  TO authenticated
  USING (public.is_admin_or_hr(auth.uid()));

-- Empleados pueden insertar solo como ellos mismos
CREATE POLICY "Employees can insert own kudos"
  ON public.kudos FOR INSERT
  TO authenticated
  WITH CHECK (
    from_employee_id IN (
      SELECT id FROM public.employees WHERE auth_user_id = auth.uid()
    )
  );

-- Solo admin/HR puede actualizar (para ocultar)
CREATE POLICY "Admin/HR can update kudos"
  ON public.kudos FOR UPDATE
  TO authenticated
  USING (public.is_admin_or_hr(auth.uid()))
  WITH CHECK (public.is_admin_or_hr(auth.uid()));

-- Trigger updated_at
CREATE TRIGGER kudos_updated_at
  BEFORE UPDATE ON public.kudos
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- RPC create_kudo con validaciones server-side
CREATE OR REPLACE FUNCTION public.create_kudo(
  p_to_employee_id UUID,
  p_category TEXT,
  p_message TEXT,
  p_notify_manager BOOLEAN DEFAULT true
)
RETURNS public.kudos
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_from_employee_id UUID;
  v_max_per_day INT;
  v_max_same_receiver_per_week INT;
  v_banned_words JSONB;
  v_word TEXT;
  v_today_count INT;
  v_week_same_count INT;
  v_enabled TEXT;
  v_new public.kudos;
  v_lower_msg TEXT;
BEGIN
  -- Validar que kudos esté habilitado
  SELECT valor INTO v_enabled FROM public.configuraciones WHERE clave = 'kudos_enabled';
  IF COALESCE(v_enabled, 'false') <> 'true' THEN
    RAISE EXCEPTION 'Reconocimientos está desactivado';
  END IF;

  -- Resolver employee del usuario actual
  SELECT id INTO v_from_employee_id
  FROM public.employees
  WHERE auth_user_id = auth.uid() AND activo = true
  LIMIT 1;

  IF v_from_employee_id IS NULL THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;

  IF v_from_employee_id = p_to_employee_id THEN
    RAISE EXCEPTION 'No puedes reconocerte a ti mismo';
  END IF;

  IF char_length(trim(p_message)) = 0 OR char_length(p_message) > 200 THEN
    RAISE EXCEPTION 'El mensaje debe tener entre 1 y 200 caracteres';
  END IF;

  -- Cargar configuración
  SELECT COALESCE(NULLIF(valor, '')::INT, 3) INTO v_max_per_day
    FROM public.configuraciones WHERE clave = 'kudos_max_per_day';
  v_max_per_day := COALESCE(v_max_per_day, 3);

  SELECT COALESCE(NULLIF(valor, '')::INT, 1) INTO v_max_same_receiver_per_week
    FROM public.configuraciones WHERE clave = 'kudos_max_same_receiver_per_week';
  v_max_same_receiver_per_week := COALESCE(v_max_same_receiver_per_week, 1);

  SELECT COALESCE(valor::JSONB, '[]'::JSONB) INTO v_banned_words
    FROM public.configuraciones WHERE clave = 'kudos_banned_words';
  v_banned_words := COALESCE(v_banned_words, '[]'::JSONB);

  -- Filtro de palabras prohibidas (case insensitive)
  v_lower_msg := lower(p_message);
  FOR v_word IN SELECT jsonb_array_elements_text(v_banned_words) LOOP
    IF v_word IS NOT NULL AND length(trim(v_word)) > 0
       AND position(lower(v_word) IN v_lower_msg) > 0 THEN
      RAISE EXCEPTION 'El mensaje contiene palabras no permitidas';
    END IF;
  END LOOP;

  -- Límite diario
  SELECT count(*) INTO v_today_count
  FROM public.kudos
  WHERE from_employee_id = v_from_employee_id
    AND created_at >= date_trunc('day', now() AT TIME ZONE 'America/Mexico_City') AT TIME ZONE 'America/Mexico_City';

  IF v_today_count >= v_max_per_day THEN
    RAISE EXCEPTION 'Ya enviaste el máximo de % reconocimientos hoy', v_max_per_day;
  END IF;

  -- Límite semanal por mismo receptor (últimos 7 días)
  SELECT count(*) INTO v_week_same_count
  FROM public.kudos
  WHERE from_employee_id = v_from_employee_id
    AND to_employee_id = p_to_employee_id
    AND created_at >= (now() - interval '7 days');

  IF v_week_same_count >= v_max_same_receiver_per_week THEN
    RAISE EXCEPTION 'Ya reconociste a esta persona esta semana';
  END IF;

  INSERT INTO public.kudos (from_employee_id, to_employee_id, category, message, notify_manager)
  VALUES (v_from_employee_id, p_to_employee_id, p_category, trim(p_message), COALESCE(p_notify_manager, true))
  RETURNING * INTO v_new;

  RETURN v_new;
END;
$$;

REVOKE ALL ON FUNCTION public.create_kudo(UUID, TEXT, TEXT, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_kudo(UUID, TEXT, TEXT, BOOLEAN) TO authenticated;

-- RPC para ocultar / restaurar (admin/HR)
CREATE OR REPLACE FUNCTION public.set_kudo_hidden(
  p_kudo_id UUID,
  p_hidden BOOLEAN,
  p_reason TEXT DEFAULT NULL
)
RETURNS public.kudos
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.kudos;
BEGIN
  IF NOT public.is_admin_or_hr(auth.uid()) THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;

  UPDATE public.kudos
  SET hidden = p_hidden,
      hidden_by = CASE WHEN p_hidden THEN auth.uid() ELSE NULL END,
      hidden_reason = CASE WHEN p_hidden THEN p_reason ELSE NULL END,
      hidden_at = CASE WHEN p_hidden THEN now() ELSE NULL END
  WHERE id = p_kudo_id
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.set_kudo_hidden(UUID, BOOLEAN, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_kudo_hidden(UUID, BOOLEAN, TEXT) TO authenticated;

-- Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.kudos;
ALTER TABLE public.kudos REPLICA IDENTITY FULL;

-- Seed de configuración
INSERT INTO public.configuraciones (clave, valor) VALUES
  ('kudos_enabled', 'false'),
  ('kudos_max_per_day', '3'),
  ('kudos_max_same_receiver_per_week', '1'),
  ('kudos_banned_words', '[]'),
  ('kudos_categories', '[{"key":"teamwork","label":"Trabajo en equipo","emoji":"🤝"},{"key":"barista","label":"Excelencia en barra","emoji":"☕"},{"key":"vibe","label":"Buena onda","emoji":"💛"},{"key":"initiative","label":"Iniciativa","emoji":"🚀"},{"key":"save","label":"Salvada del día","emoji":"🦸"}]')
ON CONFLICT (clave) DO NOTHING;
