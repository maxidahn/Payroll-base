-- Agregar campos para prima vacacional en vacations (similar a aguinaldo en payroll)
ALTER TABLE public.vacations 
ADD COLUMN prima_vacacional numeric DEFAULT 0,
ADD COLUMN prima_vacacional_pagada boolean DEFAULT false,
ADD COLUMN prima_vacacional_fecha_pago date,
ADD COLUMN prima_vacacional_pagada_por uuid;