import { test, expect } from 'bun:test';
import { recentPayrollPeriods, payrollTrendPoints, paymentProgressCounts, monthlyPayrollTotal } from './payrollPresentation.ts';

test('la gráfica incluye exactamente seis quincenas y cruza años', () => {
  expect(recentPayrollPeriods('2026-02-Q1')).toEqual(['2025-11-Q2', '2025-12-Q1', '2025-12-Q2', '2026-01-Q1', '2026-01-Q2', '2026-02-Q1']);
});
test('la gráfica suma total_pagar sin recalcular los registros y completa períodos vacíos', () => {
  expect(payrollTrendPoints(['2026-11-Q1', '2026-11-Q2'], [
    { periodo: '2026-11-Q2', total_pagar: '100.50' }, { periodo: '2026-11-Q2', total_pagar: 200 },
  ])).toEqual([{ periodo: '2026-11-Q1', total: 0 }, { periodo: '2026-11-Q2', total: 300.5 }]);
});
test('progreso cuenta pagos visibles sin alterar los montos', () => {
  expect(paymentProgressCounts([{ pagado: true }, { pagado: false }, { pagado: false }])).toEqual({ paid: 1, total: 3, pending: 2, percent: 1 / 3 * 100 });
  expect(paymentProgressCounts([])).toEqual({ paid: 0, total: 0, pending: 0, percent: 0 });
});

test('gasto mensual suma ambas quincenas, pagadas y pendientes, sin recalcular nómina', () => {
  expect(monthlyPayrollTotal([
    { periodo: '2026-11-Q1', total_pagar: 10000, pagado: true },
    { periodo: '2026-11-Q1', total_pagar: '5000', pagado: true },
    { periodo: '2026-11-Q2', total_pagar: 12000, pagado: false },
    { periodo: '2026-11-Q2', total_pagar: '6000', pagado: false },
  ])).toBe(33000);
  expect(monthlyPayrollTotal([])).toBe(0);
});