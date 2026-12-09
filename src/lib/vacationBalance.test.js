import { test, expect } from 'bun:test';
import { vacationBalance, vacationDaysByLaw } from './vacationBalance.ts';

test('tabla LFT: 12,14,16,18,20; 22 de 6 a 10,28 de 21 a 25', () => {
  expect([0,1,2,3,4,5,6,10,11,20,21,25,26].map(vacationDaysByLaw)).toEqual([0,12,14,16,18,20,22,22,24,26,28,28,30]);
});
test('no nace saldo antes del primer aniversario', () => {
  expect(vacationBalance('2026-05-01', [], '2027-04-30').available).toBe(0);
  expect(vacationBalance('2026-05-01', [], '2027-05-01').available).toBe(12);
});
test('vigencia ordinaria 18 meses y concesión en los primeros 6 meses', () => {
  const c = vacationBalance('2024-05-01', [], '2025-05-01').cycles[0];
  expect(c.grantBy).toBe('2025-11-01');
  expect(c.expiresOn).toBe('2026-11-01');
  expect(vacationBalance('2024-05-01', [], '2026-11-01').available).toBe(26);
  const b = vacationBalance('2024-05-01', [], '2026-11-02');
  expect(b.available).toBe(14);
  expect(b.reviewDays).toBe(12);
  expect(b.cycles[0].status).toBe('revisar');
});
test('enero no reinicia y FIFO consume primero el ciclo más antiguo', () => {
  const usage = [{ fecha_inicio: '2026-01-05', dias: 15, estado: 'aprobado' }];
  const b = vacationBalance('2023-12-01', usage, '2026-01-20');
  expect(b.cycles.map(c => c.used)).toEqual([12,3]);
  expect(b.available).toBe(11);
  expect(vacationBalance('2023-12-01', [], '2025-12-31').available).toBe(26);
  expect(vacationBalance('2023-12-01', [], '2026-01-01').available).toBe(26);
});
test('rechazos y pendientes no consumen; adelantos sí consumen del siguiente ciclo', () => {
  const b = vacationBalance('2026-05-01', [
    { fecha_inicio: '2026-12-01', dias: 5, estado: 'aprobado' },
    { fecha_inicio: '2027-05-01', dias: 4, estado: 'rechazado' },
    { fecha_inicio: '2027-05-01', dias: 3, estado: 'pendiente' },
  ], '2027-05-01');
  expect(b.available).toBe(7);
});
test('reservas futuras descuentan saldo y cancelar lo restaura', () => {
  expect(vacationBalance('2025-01-01', [{ fecha_inicio: '2026-03-01', dias: 4, estado: 'aprobado' }], '2026-01-01').available).toBe(8);
  expect(vacationBalance('2025-01-01', [], '2026-01-01').available).toBe(12);
});
test('aniversarios de 29 de febrero no se desplazan a marzo', () => {
  const b = vacationBalance('2024-02-29', [], '2025-02-28');
  expect(b.cycles[0].earnedOn).toBe('2025-02-28');
  expect(b.cycles[0].expiresOn).toBe('2026-08-28');
});
test('finiquito incorpora saldo vigente más proporcional del ciclo en curso, menos adelantos', () => {
  const b = vacationBalance('2025-01-01', [], '2026-07-02');
  expect(b.settlementDays).toBeCloseTo(12 + 14 * 182 / 365, 8);
});
test('finiquito no descuenta vacaciones reservadas posteriores a la baja', () => {
  const future = [{ fecha_inicio: '2026-12-01', dias: 12, estado: 'aprobado' }];
  const actual = vacationBalance('2025-01-01', future, '2026-07-02', false);
  expect(actual.settlementDays).toBeCloseTo(12 + 14 * 182 / 365, 8);
});
