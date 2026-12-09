-- Fix Prueba employee March Q2 payroll
UPDATE public.payroll 
SET bonos = 500, total_pagar = total_pagar + 500
WHERE id = 'd4e95803-60a8-4bac-ac63-94050907f1ef';