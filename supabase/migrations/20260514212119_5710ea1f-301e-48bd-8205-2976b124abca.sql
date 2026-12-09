UPDATE public.payroll
SET dias_trabajados = 10,
    salario_quincenal_calculado = 6333,
    bono_puntualidad_excluido = false,
    bono_puntualidad_descuento_pct = 100,
    bono_puntualidad_comentario = NULL,
    bonos = 1000,
    total_pagar = 7333,
    updated_at = now()
WHERE employee_id = '035c1650-c278-4e72-b412-c4478e0cf951'
  AND periodo = '2026-05-Q1';