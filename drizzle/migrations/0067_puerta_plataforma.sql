-- Puerta de plataforma: lo que Note Solutions (HQ) puede pedirle a ESTA instalación y cómo se
-- aplica el estado de la suscripción. HQ nunca entra a la base: llama a la función «platform»
-- con cada petición firmada, y esa función usa solo lo que este archivo define.
--
-- Estados (los mismos de HQ):
--   PRUEBA, ACTIVA, GRACIA  → uso normal (GRACIA y PRUEBA avisan en pantalla)
--   SUSPENDIDA              → solo lectura
--   BLOQUEADA, CANCELADA    → sin acceso a los datos

CREATE SCHEMA IF NOT EXISTS plataforma;
REVOKE ALL ON SCHEMA plataforma FROM PUBLIC;
REVOKE ALL ON SCHEMA plataforma FROM anon, authenticated;
GRANT USAGE ON SCHEMA plataforma TO service_role;

-- Una sola fila: el estado que dictó HQ.
CREATE TABLE IF NOT EXISTS plataforma.estado (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  instalacion_id uuid NOT NULL DEFAULT gen_random_uuid(),
  hq_ref text,
  estado text NOT NULL DEFAULT 'ACTIVA'
    CHECK (estado IN ('PRUEBA', 'ACTIVA', 'GRACIA', 'SUSPENDIDA', 'BLOQUEADA', 'CANCELADA')),
  nota text,
  plan text,
  prueba_hasta timestamptz,
  pagado_hasta timestamptz,
  lista_para_eliminar_en timestamptz,
  vinculada_en timestamptz,
  actualizado_en timestamptz NOT NULL DEFAULT now()
);
INSERT INTO plataforma.estado (id) VALUES (true) ON CONFLICT (id) DO NOTHING;

-- Respuestas ya dadas: repetir una petición con la misma clave devuelve lo mismo y no la ejecuta dos veces.
CREATE TABLE IF NOT EXISTS plataforma.idempotencia (
  clave text PRIMARY KEY,
  huella text NOT NULL,
  status integer NOT NULL,
  respuesta jsonb NOT NULL,
  creada_en timestamptz NOT NULL DEFAULT now()
);

-- Todo lo que HQ hizo en esta instalación.
CREATE TABLE IF NOT EXISTS plataforma.bitacora (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  en timestamptz NOT NULL DEFAULT now(),
  accion text NOT NULL,
  detalle jsonb NOT NULL DEFAULT '{}'::jsonb
);

ALTER TABLE plataforma.estado ENABLE ROW LEVEL SECURITY;
ALTER TABLE plataforma.idempotencia ENABLE ROW LEVEL SECURITY;
ALTER TABLE plataforma.bitacora ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA plataforma FROM PUBLIC, anon, authenticated;

-- ── Lo que ve la aplicación ────────────────────────────────────────────────────────────────────

-- Estado para las pantallas. El motivo y las fechas solo los ve quien inició sesión;
-- las pantallas le muestran el motivo únicamente al administrador.
CREATE OR REPLACE FUNCTION public.estado_instalacion()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT CASE WHEN auth.uid() IS NULL
    THEN jsonb_build_object('estado', e.estado)
    ELSE jsonb_build_object('estado', e.estado, 'nota', e.nota,
                            'prueba_hasta', e.prueba_hasta, 'pagado_hasta', e.pagado_hasta,
                            -- Con la cuenta bloqueada la pantalla no puede leer los roles: se le dice aquí.
                            'es_admin', EXISTS (SELECT 1 FROM public.user_roles r
                                                 WHERE r.user_id = auth.uid() AND r.role = 'admin'))
  END
  FROM plataforma.estado e;
$$;
REVOKE ALL ON FUNCTION public.estado_instalacion() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.estado_instalacion() TO anon, authenticated, service_role;

-- ¿El estado permite leer / escribir? Lo usan las reglas de archivos.
CREATE OR REPLACE FUNCTION public.plataforma_permite(p_que text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT CASE p_que
    WHEN 'leer' THEN e.estado NOT IN ('BLOQUEADA', 'CANCELADA')
    WHEN 'escribir' THEN e.estado NOT IN ('SUSPENDIDA', 'BLOQUEADA', 'CANCELADA')
    ELSE false
  END
  FROM plataforma.estado e;
$$;
REVOKE ALL ON FUNCTION public.plataforma_permite(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.plataforma_permite(text) TO anon, authenticated, service_role;

-- Guardia de la API de datos: corre antes de CADA consulta de una persona (ver deploy/rest/Dockerfile).
-- Las funciones de servidor y las tareas programadas (rol de servicio) no pasan por aquí.
CREATE OR REPLACE FUNCTION public.plataforma_guardia()
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_estado text;
  v_rol text := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', 'anon');
  v_ruta text := coalesce(current_setting('request.path', true), '');
BEGIN
  IF v_rol = 'service_role' THEN RETURN; END IF;
  SELECT estado INTO v_estado FROM plataforma.estado;
  IF v_estado IN ('BLOQUEADA', 'CANCELADA') THEN
    -- Lo único que se puede consultar es el propio estado, para explicarlo en pantalla.
    IF v_ruta = '/rpc/estado_instalacion' THEN RETURN; END IF;
    RAISE sqlstate 'PGRST' USING
      message = jsonb_build_object(
        'code', 'PLAT_SIN_ACCESO',
        'message', 'El servicio de esta cuenta no está disponible.',
        'details', v_estado,
        'hint', 'Comunícate con Note Solutions.')::text,
      detail = jsonb_build_object('status', 403, 'headers', jsonb_build_object())::text;
  ELSIF v_estado = 'SUSPENDIDA' THEN
    -- Solo lectura: cualquier intento de guardar falla en la base, no solo en la pantalla.
    PERFORM set_config('transaction_read_only', 'on', true);
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.plataforma_guardia() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.plataforma_guardia() TO anon, authenticated, service_role;

-- Los archivos no pasan por la API de datos: mismas reglas, aplicadas sobre storage.objects.
DROP POLICY IF EXISTS plataforma_leer ON storage.objects;
CREATE POLICY plataforma_leer ON storage.objects AS RESTRICTIVE FOR SELECT TO anon, authenticated
  USING (public.plataforma_permite('leer'));
DROP POLICY IF EXISTS plataforma_crear ON storage.objects;
CREATE POLICY plataforma_crear ON storage.objects AS RESTRICTIVE FOR INSERT TO anon, authenticated
  WITH CHECK (public.plataforma_permite('escribir'));
DROP POLICY IF EXISTS plataforma_cambiar ON storage.objects;
CREATE POLICY plataforma_cambiar ON storage.objects AS RESTRICTIVE FOR UPDATE TO anon, authenticated
  USING (public.plataforma_permite('escribir'));
DROP POLICY IF EXISTS plataforma_borrar ON storage.objects;
CREATE POLICY plataforma_borrar ON storage.objects AS RESTRICTIVE FOR DELETE TO anon, authenticated
  USING (public.plataforma_permite('escribir'));

-- ── Lo que usa la función «platform» (solo el rol de servicio) ─────────────────────────────────

CREATE OR REPLACE FUNCTION plataforma.ver()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'id', e.instalacion_id,
    'hqRef', e.hq_ref,
    'status', e.estado,
    'note', e.nota,
    'plan', e.plan,
    'trialEndsAt', e.prueba_hasta,
    'paidUntil', e.pagado_hasta,
    'readyToDestroyAt', e.lista_para_eliminar_en,
    'linkedAt', e.vinculada_en,
    'updatedAt', e.actualizado_en,
    'name', (SELECT nullif(c.nombre_comercial, '') FROM public.empresa_config c WHERE c.id = 1))
  FROM plataforma.estado e;
$$;

-- Vincula la instalación con su suscripción en HQ. Una instalación ya vinculada no acepta otra.
CREATE OR REPLACE FUNCTION plataforma.vincular(
  p_hq_ref text, p_nombre text, p_estado text, p_plan text,
  p_prueba_hasta timestamptz, p_pagado_hasta timestamptz)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_actual text;
BEGIN
  IF coalesce(p_hq_ref, '') = '' THEN RAISE EXCEPTION 'hq_ref_requerido'; END IF;
  SELECT hq_ref INTO v_actual FROM plataforma.estado FOR UPDATE;
  IF v_actual IS NOT NULL AND v_actual <> p_hq_ref THEN RAISE EXCEPTION 'ya_vinculada'; END IF;
  UPDATE plataforma.estado SET
    hq_ref = p_hq_ref,
    estado = coalesce(p_estado, estado),
    plan = coalesce(p_plan, plan),
    prueba_hasta = coalesce(p_prueba_hasta, prueba_hasta),
    pagado_hasta = coalesce(p_pagado_hasta, pagado_hasta),
    vinculada_en = coalesce(vinculada_en, now()),
    actualizado_en = now()
   WHERE id;
  -- El nombre que HQ conoce queda de punto de partida; el cliente lo cambia en su ficha.
  IF coalesce(p_nombre, '') <> '' THEN
    UPDATE public.empresa_config SET nombre_comercial = p_nombre
     WHERE id = 1 AND coalesce(nombre_comercial, '') = '';
  END IF;
  RETURN plataforma.ver();
END;
$$;

-- Cambio de estado dictado por HQ. Solo cambia los campos que llegan en p_cambios.
CREATE OR REPLACE FUNCTION plataforma.cambiar_estado(p_cambios jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF (SELECT lista_para_eliminar_en IS NOT NULL FROM plataforma.estado) THEN
    RAISE EXCEPTION 'lista_para_eliminar';
  END IF;
  UPDATE plataforma.estado SET
    estado = CASE WHEN p_cambios ? 'status' THEN p_cambios ->> 'status' ELSE estado END,
    nota = CASE WHEN p_cambios ? 'note' THEN p_cambios ->> 'note' ELSE nota END,
    plan = CASE WHEN p_cambios ? 'plan' THEN p_cambios ->> 'plan' ELSE plan END,
    prueba_hasta = CASE WHEN p_cambios ? 'trialEndsAt' THEN (p_cambios ->> 'trialEndsAt')::timestamptz ELSE prueba_hasta END,
    pagado_hasta = CASE WHEN p_cambios ? 'paidUntil' THEN (p_cambios ->> 'paidUntil')::timestamptz ELSE pagado_hasta END,
    actualizado_en = now()
   WHERE id;
  RETURN plataforma.ver();
END;
$$;

-- Último paso antes de que HQ destruya el proyecto: exige CANCELADA y la referencia correcta,
-- y deja la instalación cerrada para siempre.
CREATE OR REPLACE FUNCTION plataforma.confirmar_eliminacion(p_hq_ref text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  e plataforma.estado%ROWTYPE;
BEGIN
  SELECT * INTO e FROM plataforma.estado FOR UPDATE;
  IF e.hq_ref IS NULL OR e.hq_ref <> coalesce(p_hq_ref, '') THEN RAISE EXCEPTION 'referencia_distinta'; END IF;
  IF e.estado <> 'CANCELADA' THEN RAISE EXCEPTION 'no_cancelada'; END IF;
  UPDATE plataforma.estado SET lista_para_eliminar_en = coalesce(lista_para_eliminar_en, now()), actualizado_en = now()
   WHERE id;
  RETURN plataforma.ver();
END;
$$;

-- Usuario por correo y si es administrador (para crear al primer administrador sin duplicarlo).
CREATE OR REPLACE FUNCTION plataforma.usuario(p_correo text)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'id', u.id,
    'email', u.email,
    'yaEntro', u.last_sign_in_at IS NOT NULL,
    'esAdmin', EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = u.id AND r.role = 'admin'))
  FROM auth.users u
  WHERE lower(u.email) = lower(p_correo)
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION plataforma.hacer_admin(p_usuario uuid)
RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = ''
AS $$
  INSERT INTO public.user_roles (user_id, role) VALUES (p_usuario, 'admin')
  ON CONFLICT (user_id, role) DO NOTHING;
$$;

-- Cuánto se usa la instalación. Solo números: ningún dato de personas.
CREATE OR REPLACE FUNCTION plataforma.uso()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'employees', (SELECT count(*) FROM public.employees),
    'activeEmployees', (SELECT count(*) FROM public.employees WHERE activo IS NOT FALSE),
    'branches', (SELECT count(*) FROM public.sucursales),
    'users', (SELECT coalesce(jsonb_object_agg(role, n), '{}'::jsonb)
                FROM (SELECT role::text, count(*) AS n FROM public.user_roles GROUP BY role) r),
    'lastActivityAt', (SELECT max(last_sign_in_at) FROM auth.users),
    'files', (SELECT count(*) FROM storage.objects),
    'storageBytes', (SELECT coalesce(sum((metadata ->> 'size')::bigint), 0) FROM storage.objects),
    'databaseBytes', pg_database_size(current_database()),
    'migrations', (SELECT count(*) FROM instalacion.migraciones));
$$;

-- Salud: cuántos administradores hay y cuántas migraciones se aplicaron.
CREATE OR REPLACE FUNCTION plataforma.salud()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'status', e.estado,
    'hqRef', e.hq_ref,
    'admins', (SELECT count(*) FROM public.user_roles WHERE role = 'admin'),
    'migrations', (SELECT count(*) FROM instalacion.migraciones),
    'lastMigration', (SELECT max(nombre) FROM instalacion.migraciones WHERE origen = 'drizzle'))
  FROM plataforma.estado e;
$$;

-- Copia completa de los datos del cliente (para entregársela cuando la pide o se va).
-- Incluye todas las tablas de la aplicación, las cuentas (sin contraseñas) y la lista de archivos.
CREATE OR REPLACE FUNCTION plataforma.exportar()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  t record;
  v_filas jsonb;
  v_tablas jsonb := '{}'::jsonb;
BEGIN
  FOR t IN
    SELECT c.relname FROM pg_catalog.pg_class c
      JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relkind = 'r'
     ORDER BY c.relname
  LOOP
    EXECUTE format('SELECT coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) FROM public.%I x', t.relname) INTO v_filas;
    v_tablas := v_tablas || jsonb_build_object(t.relname, v_filas);
  END LOOP;
  RETURN jsonb_build_object(
    'exportedAt', now(),
    'instance', plataforma.ver(),
    'tables', v_tablas,
    'accounts', (SELECT coalesce(jsonb_agg(jsonb_build_object(
                   'id', u.id, 'email', u.email, 'createdAt', u.created_at, 'lastSignInAt', u.last_sign_in_at)), '[]'::jsonb)
                   FROM auth.users u),
    'files', (SELECT coalesce(jsonb_agg(jsonb_build_object(
                'bucket', o.bucket_id, 'path', o.name, 'bytes', (o.metadata ->> 'size')::bigint, 'createdAt', o.created_at)), '[]'::jsonb)
                FROM storage.objects o));
END;
$$;

-- Busca una respuesta ya dada / la guarda.
CREATE OR REPLACE FUNCTION plataforma.respuesta_previa(p_clave text)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT jsonb_build_object('huella', i.huella, 'status', i.status, 'respuesta', i.respuesta)
  FROM plataforma.idempotencia i WHERE i.clave = p_clave;
$$;

CREATE OR REPLACE FUNCTION plataforma.guardar_respuesta(p_clave text, p_huella text, p_status integer, p_respuesta jsonb)
RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = ''
AS $$
  INSERT INTO plataforma.idempotencia (clave, huella, status, respuesta)
  VALUES (p_clave, p_huella, p_status, p_respuesta)
  ON CONFLICT (clave) DO NOTHING;
  DELETE FROM plataforma.idempotencia WHERE creada_en < now() - interval '90 days';
$$;

CREATE OR REPLACE FUNCTION plataforma.anotar(p_accion text, p_detalle jsonb)
RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = ''
AS $$
  INSERT INTO plataforma.bitacora (accion, detalle) VALUES (p_accion, coalesce(p_detalle, '{}'::jsonb));
$$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA plataforma FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA plataforma TO service_role;
