-- Las sucursales salen siempre de su tabla: se quita toda regla CHECK que nombre sucursales concretas.
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.conrelid::regclass AS tabla, c.conname
    FROM pg_constraint c JOIN pg_namespace n ON n.oid = c.connamespace
    WHERE n.nspname = 'public' AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ~* 'sucursal\w*\s*(=|IN|= ANY)'
      AND pg_get_constraintdef(c.oid) ~ '''[^'']+'''
  LOOP
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', r.tabla, r.conname);
  END LOOP;
END $$;

-- Opción por sucursal: desde qué fecha los recibos listan retardos e inasistencias.
-- NULL = siempre. Sirve para el arranque del control de asistencia en cada sucursal.
ALTER TABLE public.sucursales ADD COLUMN IF NOT EXISTS incidencias_en_recibo_desde date;
COMMENT ON COLUMN public.sucursales.incidencias_en_recibo_desde IS
  'Los recibos de quincenas que empiezan antes de esta fecha no listan incidencias de asistencia. NULL = siempre se listan.';
