DELETE FROM public.attendance_records WHERE id='1df68fa4-4564-4e28-8a7b-0b772ebf8b96';
UPDATE public.attendance_records SET is_late=false WHERE id='121712bf-faa8-4440-a269-c13bb1882005';
UPDATE public.payroll
SET dias_trabajados = 15,
    bono_puntualidad_excluido = false,
    bono_puntualidad_descuento_pct = 100,
    total_pagar = salario_quincenal_calculado + 500 + 500 - descuentos - adelantos
WHERE id='0f7e96c5-b36a-4fd6-b212-b86e2b0f305f';