import { describe, expect, test } from 'bun:test';
import { calendarBranches, calendarBranchPayload } from './calendarBranches.ts';

describe('Calendario: selección de sucursales', () => {
  test('permite una sucursal', () => {
    expect(calendarBranchPayload(false, ['Centro']).sucursales).toEqual(['Centro']);
  });
  test('permite varias sucursales sin duplicarlas', () => {
    expect(calendarBranchPayload(false, ['Centro', 'Norte', 'Centro']).sucursales).toEqual(['Centro', 'Norte']);
  });
  test('todas las sucursales se guarda como alcance global', () => {
    expect(calendarBranchPayload(true, ['Centro'])).toEqual({ sucursales: null, sucursal: null });
  });
  test('no permite una selección específica vacía', () => {
    expect(() => calendarBranchPayload(false, [])).toThrow('Selecciona al menos una sucursal');
  });
  test('conserva el alcance de eventos antiguos', () => {
    expect(calendarBranches({ sucursal: 'Centro' })).toEqual(['Centro']);
    expect(calendarBranches({ sucursal: null })).toEqual([]);
  });
});