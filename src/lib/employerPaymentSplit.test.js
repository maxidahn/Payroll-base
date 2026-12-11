import { test, expect } from 'bun:test';
import { declaredSalary, splitEmployerPayment, splitWithOverrides, splitDifference, receiptPeriodFor, groupContributions, currentEmployerPaymentMonth } from './employerPaymentSplit.ts';

test('el salario declarado ante el IMSS es el salario mensual mientras no se capture otro', () => {
  expect(declaredSalary({ salario_mensual: 12000, salario_declarado_imss: null })).toBe(12000);
  expect(declaredSalary({ salario_mensual: 12000, salario_declarado_imss: 8000 })).toBe(8000);
});
test('el pago se reparte en proporción al salario declarado ante el IMSS', () => {
  const r = splitEmployerPayment(3000, [{ id: 'a', salarioDeclarado: 10000 }, { id: 'b', salarioDeclarado: 20000 }]);
  expect(r).toEqual({ a: 1000, b: 2000 });
});
test('quien declara menos de lo que gana recibe menos del pago', () => {
  const r = splitEmployerPayment(1000, [{ id: 'a', salarioDeclarado: declaredSalary({ salario_mensual: 10000, salario_declarado_imss: 5000 }) }, { id: 'b', salarioDeclarado: declaredSalary({ salario_mensual: 10000 }) }]);
  expect(r.a).toBeLessThan(r.b);
  expect(r.a + r.b).toBe(1000);
});
test('la suma del reparto siempre iguala el total del comprobante, al centavo', () => {
  const emps = [{ id: 'a', salarioDeclarado: 9000 }, { id: 'b', salarioDeclarado: 11000 }, { id: 'c', salarioDeclarado: 13000 }];
  const r = splitEmployerPayment(12345.67, emps);
  expect(splitDifference(12345.67, r)).toBe(0);
  const r2 = splitEmployerPayment(100, emps);
  expect(Math.round((r2.a + r2.b + r2.c) * 100)).toBe(10000);
});
test('un importe ajustado a mano se respeta y el resto se reparte entre los demás', () => {
  const emps = [{ id: 'a', salarioDeclarado: 10000 }, { id: 'b', salarioDeclarado: 10000 }, { id: 'c', salarioDeclarado: 20000 }];
  const r = splitWithOverrides(4000, emps, { a: 400 });
  expect(r).toEqual({ a: 400, b: 1200, c: 2400 });
  expect(splitDifference(4000, { a: 400, b: 1200, c: 2000 })).toBe(400);
});
test('el pago aparece en la segunda quincena del mes en que se paga', () => {
  expect(receiptPeriodFor('2026-12-17')).toBe('2026-12-Q2');
  expect(receiptPeriodFor('2027-01-05')).toBe('2027-01-Q2');
});
test('el registro inicia con el mes y año actuales de México, incluso en el cambio de año UTC', () => {
  expect(currentEmployerPaymentMonth(new Date('2026-12-09T22:15:00Z'))).toBe('2026-12');
  expect(currentEmployerPaymentMonth(new Date('2027-01-01T02:00:00Z'))).toBe('2026-12');
  expect(currentEmployerPaymentMonth(new Date('2027-01-01T06:00:00Z'))).toBe('2027-01');
});
test('se puede asignar un mes y año pasados al recibo Q2 sin usar la fecha actual', () => {
  expect(receiptPeriodFor('2024-03')).toBe('2024-03-Q2');
});
test('el recibo agrupa por institución con sus conceptos', () => {
  const g = groupContributions([
    { employee_id: 'a', payment_id: 'p', institucion: 'sat', concepto: null, monto: 50 },
    { employee_id: 'a', payment_id: 'q', institucion: 'imss', concepto: 'Cuotas IMSS', monto: 100.5 },
    { employee_id: 'a', payment_id: 'q', institucion: 'imss', concepto: 'Vivienda', monto: 20 },
  ]);
  expect(g.map(x => x.label)).toEqual(['IMSS', 'SAT']);
  expect(g[0].total).toBe(120.5);
  expect(g[0].lines).toHaveLength(2);
  expect(g[1].lines).toHaveLength(0);
});
