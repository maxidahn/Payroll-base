import { test, expect } from 'bun:test';
import { readVacationHistory, sortVacationsNewestFirst } from './vacationHistory.ts';

test('el saldo lee más de una página y mantiene el alcance del empleado', async () => {
  const ranges = [];
  const ids = [];
  const rows = Array.from({ length: 501 }, (_, id) => ({ id: String(id), dias: 1, fecha_inicio: '2026-01-01', estado: 'aprobado' }));
  const client = { from: () => {
    const q = {
      select: () => q, order: () => q,
      eq: (column, id) => { ids.push([column, id]); return q; },
      range: async (from, to) => { ranges.push([from, to]); return { data: rows.slice(from, to + 1), error: null }; },
    };
    return q;
  } };
  const result = await readVacationHistory(client, 'empleado');
  expect(result.data.length).toBe(501);
  expect(ranges).toEqual([[0,499],[500,999]]);
  expect(ids).toEqual([['employee_id','empleado'],['employee_id','empleado']]);
});
test('un fallo de lectura no se presenta como saldo vacío', async () => {
  const error = { message: 'sin acceso' };
  const client = { from: () => {
    const q = { select: () => q, order: () => q, eq: () => q, range: async () => ({ data: null, error }) };
    return q;
  } };
  expect(await readVacationHistory(client, 'empleado')).toEqual({ data: null, error });
});

test('el historial administrativo conserva todos los años y muestra primero la solicitud más reciente', () => {
  const rows = [
    { id: 'vieja', fecha_inicio: '2024-01-10', created_at: '2025-12-01T10:00:00Z' },
    { id: 'nueva', fecha_inicio: '2026-12-20', created_at: '2026-12-08T10:00:00Z' },
    { id: 'media', fecha_inicio: '2025-06-09', created_at: '2025-12-09T10:00:00Z' },
  ];
  expect(sortVacationsNewestFirst(rows).map(row => row.id)).toEqual(['nueva', 'media', 'vieja']);
  expect(rows.map(row => row.id)).toEqual(['vieja', 'nueva', 'media']);
});