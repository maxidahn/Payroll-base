UPDATE public.payroll
SET bonos = 233,
    total_pagar = salario_quincenal_calculado + 233 - descuentos - adelantos
WHERE id = '4ffde9b2-f59c-4e72-b469-7bd587b1770e';