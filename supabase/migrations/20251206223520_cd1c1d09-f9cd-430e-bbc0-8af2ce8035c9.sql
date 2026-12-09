-- Agregar campos de aguinaldo a la tabla payroll
ALTER TABLE public.payroll 
ADD COLUMN aguinaldo numeric DEFAULT 0,
ADD COLUMN aguinaldo_pagado boolean DEFAULT false,
ADD COLUMN aguinaldo_fecha_pago date,
ADD COLUMN aguinaldo_pagado_por uuid;