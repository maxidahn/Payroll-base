UPDATE public.payroll
SET salario_quincenal_calculado = 5250,
    dias_trabajados = 15,
    bonos = 500,
    descuentos = 0,
    adelantos = 0,
    bono_puntualidad_excluido = false,
    bono_puntualidad_descuento_pct = 100,
    bono_productividad_excluido = false,
    bono_productividad_descuento_pct = 100,
    bono_puntualidad_comentario = NULL,
    total_pagar = 5750
WHERE id = '0f7e96c5-b36a-4fd6-b212-b86e2b0f305f';