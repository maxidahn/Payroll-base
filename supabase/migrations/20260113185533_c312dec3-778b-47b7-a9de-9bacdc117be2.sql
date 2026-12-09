-- Eliminar columnas de prima vacacional de la tabla payroll
ALTER TABLE public.payroll 
DROP COLUMN IF EXISTS prima_vacacional,
DROP COLUMN IF EXISTS prima_vacacional_pagada,
DROP COLUMN IF EXISTS prima_vacacional_fecha_pago,
DROP COLUMN IF EXISTS prima_vacacional_pagada_por;

-- Eliminar columnas de prima vacacional de la tabla vacations
ALTER TABLE public.vacations 
DROP COLUMN IF EXISTS prima_vacacional,
DROP COLUMN IF EXISTS prima_vacacional_pagada,
DROP COLUMN IF EXISTS prima_vacacional_fecha_pago,
DROP COLUMN IF EXISTS prima_vacacional_pagada_por;