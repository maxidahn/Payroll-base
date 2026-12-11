-- Una instalación nueva nace vacía y sin datos de un giro en particular.
-- 1) Reconocimientos: la categoría inicial «Excelencia en barra» era de cafetería. Solo se cambia
--    si nadie editó todavía la lista (sigue con el valor de fábrica).
UPDATE public.configuraciones
SET valor = replace(
  valor,
  '{"key":"barista","label":"Excelencia en barra","emoji":"☕"}',
  '{"key":"service","label":"Excelencia en el servicio","emoji":"⭐"}'
)
WHERE clave = 'kudos_categories'
  AND valor LIKE '%"key":"barista","label":"Excelencia en barra"%'
  AND NOT EXISTS (SELECT 1 FROM public.kudos WHERE category = 'barista');

-- 2) Ajustes de un programa de lealtad que no forma parte del producto.
DO $$ BEGIN
  IF to_regclass('public.club_settings') IS NOT NULL THEN
    DELETE FROM public.club_settings;
  END IF;
END $$;
