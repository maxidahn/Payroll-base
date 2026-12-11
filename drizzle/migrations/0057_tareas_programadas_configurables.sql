-- Tareas programadas del producto base.
-- La dirección del proyecto y la credencial de servidor NUNCA se escriben aquí: se guardan en Vault
-- durante el alta de cada instalación (ver docs/ALTA.md):
--   select vault.create_secret('https://<proyecto>.supabase.co', 'app_project_url');
--   select vault.create_secret('<service_role_key>', 'app_cron_key');
-- Solo se crean si faltan: repetir CREATE EXTENSION sobre una ya instalada vuelve a correr
-- los ajustes de permisos de la plataforma y falla.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN CREATE EXTENSION pg_cron; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net') THEN CREATE EXTENSION pg_net; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'supabase_vault') THEN CREATE EXTENSION supabase_vault; END IF;
END $$;

CREATE SCHEMA IF NOT EXISTS privado;
REVOKE ALL ON SCHEMA privado FROM PUBLIC, anon, authenticated;

-- 1) Quitar tareas heredadas: las que llaman funciones que ya no existen en el base
--    y cualquiera con dirección o clave escritas en el comando.
DO $$
DECLARE j record;
BEGIN
  FOR j IN
    SELECT jobid, jobname FROM cron.job
    WHERE jobname IN ('sync-shopify-inventory-nightly', 'convenios-renovacion-diaria', 'auto-finiquito-contratos-daily')
       OR command ~* '(sync-shopify-inventory|costeo-proxy|cadbury-datos|fetch-gastro-news|club-|convenios|renew_convenios|/mcp)'
       OR command ~* 'https://[a-z0-9]+\.supabase\.co'
       OR command ~ 'Bearer eyJ'
  LOOP
    PERFORM cron.unschedule(j.jobid);
  END LOOP;
END $$;

-- 2) Invocación de una Edge Function con los datos guardados en Vault.
CREATE OR REPLACE FUNCTION privado.invocar_funcion(p_nombre text, p_cuerpo jsonb DEFAULT '{}'::jsonb)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'privado', 'public' AS $$
DECLARE v_url text; v_key text;
BEGIN
  IF p_nombre !~ '^[a-z0-9-]+$' THEN RAISE EXCEPTION 'Nombre de función inválido'; END IF;
  SELECT decrypted_secret INTO v_url FROM vault.decrypted_secrets WHERE name = 'app_project_url';
  SELECT decrypted_secret INTO v_key FROM vault.decrypted_secrets WHERE name = 'app_cron_key';
  IF v_url IS NULL OR v_key IS NULL THEN
    RAISE WARNING 'Tarea % sin configurar: faltan app_project_url o app_cron_key en Vault', p_nombre;
    RETURN NULL;
  END IF;
  RETURN net.http_post(
    url := rtrim(v_url, '/') || '/functions/v1/' || p_nombre,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_key),
    body := p_cuerpo
  );
END $$;
REVOKE ALL ON FUNCTION privado.invocar_funcion(text, jsonb) FROM PUBLIC, anon, authenticated;

-- 3) Las tareas que sí quedan (horarios en UTC; México centro = UTC-6).
SELECT cron.schedule('finiquitos-contratos-vencidos', '30 6 * * *', $$SELECT privado.invocar_funcion('auto-finiquito-contratos')$$);
SELECT cron.schedule('revision-asistencia', '5 * * * *', $$SELECT privado.invocar_funcion('recheck-attendance')$$);
SELECT cron.schedule('limpieza-solicitudes-antiguas', '0 9 1 * *', $$SELECT privado.invocar_funcion('cleanup-old-requests')$$);
