
-- Fix Marco's cuota 1/6: was paid on Feb 28 but marked as not applied
UPDATE advances SET aplicado_en_quincena = true WHERE id = '58cf7fa6-a9b5-4c63-a5e6-6aa7ded019a8';
