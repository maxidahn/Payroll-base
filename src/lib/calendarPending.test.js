import { test, expect } from 'bun:test';
import { pendingOccurrences } from './calendarPending.ts';

const ev = { id: 'a', fecha: '2026-11-25', recurrencia: 'ninguna', recurrence_interval: 1, fecha_fin_recurrencia: null };

test('evento a 7 días entra en la ventana de una semana', () => {
  expect(pendingOccurrences([ev], new Map(), '2026-11-18', 7).length).toBe(1);
});
test('evento a 8 días no entra en la ventana de una semana', () => {
  expect(pendingOccurrences([ev], new Map(), '2026-11-17', 7).length).toBe(0);
});
test('evento vencido sin realizar sigue pendiente', () => {
  expect(pendingOccurrences([ev], new Map(), '2026-11-30', 7).length).toBe(1);
});
test('evento vencido realizado desaparece', () => {
  expect(pendingOccurrences([ev], new Map([['a:2026-11-25', 'realizado']]), '2026-11-30', 7).length).toBe(0);
});
test('evento vencido coordinado sigue pendiente de cierre', () => {
  expect(pendingOccurrences([ev], new Map([['a:2026-11-25', 'coordinado']]), '2026-11-30', 7).length).toBe(1);
});
test('evento vencido no realizado se cierra', () => {
  expect(pendingOccurrences([ev], new Map([['a:2026-11-25', 'no_realizado']]), '2026-11-30', 7).length).toBe(0);
});
test('sin estado guardado el evento es pendiente', () => {
  expect(pendingOccurrences([ev], new Map(), '2026-11-20', 7)[0].estado).toBe('pendiente');
});
test('evento diario sin marcar genera un solo aviso, no uno por día', () => {
  const daily = { id: 'd', fecha: '2026-10-01', recurrencia: 'diaria', recurrence_interval: 1, fecha_fin_recurrencia: null };
  const r = pendingOccurrences([daily], new Map(), '2026-11-18', 7);
  expect(r.length).toBe(1);
  expect(r[0].fecha).toBe('2026-11-18');
});
