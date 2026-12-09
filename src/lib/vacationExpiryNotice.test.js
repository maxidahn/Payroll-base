import { test, expect } from 'bun:test';
import { vacationBalance } from './vacationBalance';
import { expiredBeforeReliableHistory, expiredVacationCycles, visibleVacationCycles, VACATION_HISTORY_COMPLETE_SINCE } from './vacationExpiryNotice';

test('avisa solo después de vencer los 18 meses, por los días sin gozar', () => {
  expect(expiredVacationCycles(vacationBalance('2024-05-01', [], '2026-11-01').cycles)).toEqual([]);
  const expired = expiredVacationCycles(vacationBalance('2024-05-01', [
    { fecha_inicio: '2025-06-01', dias: 5, estado: 'aprobado' },
  ], '2026-11-02').cycles);
  expect(expired.map(c => ({ days: c.available, deadline: c.expiresOn }))).toEqual([{ days: 7, deadline: '2026-11-01' }]);
});

test('no avisa por ciclos vencidos totalmente gozados', () => {
  const balance = vacationBalance('2024-05-01', [{ fecha_inicio: '2025-06-01', dias: 12, estado: 'aprobado' }], '2026-11-02');
  expect(expiredVacationCycles(balance.cycles)).toEqual([]);
});
// Historial completo desde el 1 de enero de 2026: lo vencido antes no se puede comprobar.
test('no avisa por ciclos vencidos antes de que el historial fuera completo', () => {
  // Ingreso 2019, sin registros anteriores a 2026: antes aparecían decenas de días "vencidos".
  const balance = vacationBalance('2019-03-01', [], '2026-12-08');
  const viejos = balance.cycles.filter(c => c.status === 'revisar' && c.expiresOn < VACATION_HISTORY_COMPLETE_SINCE);
  expect(viejos.length).toBeGreaterThan(0);
  const avisos = expiredVacationCycles(balance.cycles);
  expect(avisos.every(c => c.expiresOn >= VACATION_HISTORY_COMPLETE_SINCE)).toBe(true);
  // El ciclo ganado el 1-mar-2024 venció el 1-sep-2025 (oculto); el del 1-mar-2025 venció el 1-sep-2026 (se avisa).
  expect(avisos.map(c => c.expiresOn)).toEqual(['2026-09-01']);
  expect(visibleVacationCycles(balance.cycles).some(c => expiredBeforeReliableHistory(c))).toBe(false);
});

test('un ciclo vencido el mismo 1 de enero de 2026 sí se avisa; uno del 31 de diciembre de 2025 no', () => {
  const enLaFecha = vacationBalance('2023-07-01', [], '2026-12-08');
  expect(expiredVacationCycles(enLaFecha.cycles).map(c => c.expiresOn)).toContain('2026-01-01');
  const unDiaAntes = vacationBalance('2023-06-30', [], '2026-12-08');
  expect(expiredVacationCycles(unDiaAntes.cycles).map(c => c.expiresOn)).not.toContain('2025-12-30');
});

test('ocultar avisos antiguos no cambia saldos ni días de liquidación', () => {
  const balance = vacationBalance('2019-03-01', [{ fecha_inicio: '2026-05-04', dias: 6, estado: 'aprobado' }], '2026-12-08');
  const copia = JSON.parse(JSON.stringify(balance));
  expiredVacationCycles(balance.cycles); visibleVacationCycles(balance.cycles);
  expect(JSON.parse(JSON.stringify(balance))).toEqual(copia);
});
