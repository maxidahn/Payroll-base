-- Agregar campos para tarjeta bancaria en tabla employees
ALTER TABLE public.employees 
ADD COLUMN tarjeta text,
ADD COLUMN banco_tarjeta text;