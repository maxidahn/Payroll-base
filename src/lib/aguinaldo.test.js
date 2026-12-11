import { test, expect } from 'bun:test';
import { annualAguinaldo, isAguinaldoPeriod, pendingAguinaldo } from '../../supabase/functions/_shared/aguinaldo.ts';

test('sueldo 18,000 y 3 años: 15 días completos en diciembre 2026 = $9,000', () => {
  expect(annualAguinaldo(18000, '2023-12-01', 2026)).toBe(9000);
});
test('sueldo 10,000: $5,000 completos, sin repetir el aguinaldo ya pagado', () => {
  expect(annualAguinaldo(10000, '2024-12-12', 2026)).toBe(5000);
  expect(pendingAguinaldo({ aguinaldo: 5000, aguinaldo_pagado: true })).toBe(0);
  expect(pendingAguinaldo({ aguinaldo: 5000, aguinaldo_pagado: false })).toBe(5000);
});
test('ingreso del 23 de noviembre: 39 días y $534 proporcionales', () => {
  expect(annualAguinaldo(10000, '2026-11-23', 2026)).toBe(534);
});
test('el 1 de enero recibe completo y los años bisiestos usan 366 días', () => {
  expect(annualAguinaldo(16000, '2026-01-01', 2026)).toBe(8000);
  expect(annualAguinaldo(12000, '2024-07-01', 2024)).toBe(3016);
});
test('contratos terminados devengan hasta su último día y no antes del ingreso', () => {
  expect(annualAguinaldo(12000, '2026-01-01', 2026, '2026-06-30')).toBe(2975);
  expect(annualAguinaldo(12000, '2027-01-01', 2026)).toBe(0);
});
test('el aguinaldo se paga en la primera quincena de diciembre desde 2026 y en los años siguientes', () => {
  expect(isAguinaldoPeriod('2026-12-Q1')).toBe(true);
  expect(isAguinaldoPeriod('2026-12-Q2')).toBe(false);
  expect(isAguinaldoPeriod('2027-12-Q1')).toBe(true);
  expect(isAguinaldoPeriod('2030-12-Q2')).toBe(false);
  expect(isAguinaldoPeriod('2026-11-Q1')).toBe(false);
  expect(isAguinaldoPeriod('2025-12-Q2')).toBe(true);
});
