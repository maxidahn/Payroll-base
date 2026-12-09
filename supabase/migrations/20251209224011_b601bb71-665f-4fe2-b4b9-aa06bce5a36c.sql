-- Agregar campos para prima vacacional en payroll (igual que aguinaldo)
ALTER TABLE public.payroll 
ADD COLUMN IF NOT EXISTS prima_vacacional numeric DEFAULT 0,
ADD COLUMN IF NOT EXISTS prima_vacacional_pagada boolean DEFAULT false,
ADD COLUMN IF NOT EXISTS prima_vacacional_fecha_pago date,
ADD COLUMN IF NOT EXISTS prima_vacacional_pagada_por uuid;