
-- Fix Néstor's advance cuota dates: registered March 30, cuotas should start from current Q2 (Mar 16-31)
UPDATE advances SET fecha = '2026-03-16' WHERE id = '4fc2cf76-95a5-413d-983f-d25d5377aea0'; -- Cuota 1/3: current period (2da quincena marzo)
UPDATE advances SET fecha = '2026-04-01' WHERE id = '1699420e-69ee-4214-a3e9-e4d4bc630faf'; -- Cuota 2/3: 1ra quincena abril
UPDATE advances SET fecha = '2026-04-16' WHERE id = '6dab816f-4de5-449e-9d31-ad0369321c6e'; -- Cuota 3/3: 2da quincena abril
