-- Fix Daniel Uribe's March Q2 payroll: bonos should store FULL amount, total_pagar adjusted for exclusions
UPDATE public.payroll 
SET bonos = 1000, total_pagar = 6500 
WHERE id = '4a1b965e-7f72-403f-bfd6-1c6ede5922dc';

-- Fix March Q1: bonos is 0 (correct for Q1), but total_pagar is correct at 6000
-- No change needed for Q1