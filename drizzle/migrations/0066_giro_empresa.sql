-- Giro de la empresa (cafetería, ferretería, zapatería…). Lo elige el administrador en la ficha y
-- de él salen los nombres y ejemplos de las pantallas. La lista de giros vive en la app (src/lib/giro.ts);
-- aquí se guarda la clave y, para «otro», el nombre que escriba el administrador.
ALTER TABLE public.empresa_config ADD COLUMN IF NOT EXISTS giro text;
ALTER TABLE public.empresa_config ADD COLUMN IF NOT EXISTS giro_otro text;
