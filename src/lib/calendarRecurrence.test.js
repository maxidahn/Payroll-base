import { describe, expect, test } from 'bun:test';
import { occurrencesBetween, recurrenceSettings } from './calendarRecurrence.ts';

describe('Calendario: recurrencias', () => {
  test('cada 3 días', () => {
    expect(occurrencesBetween({ fecha: '2026-10-01', recurrencia: 'diaria', recurrence_interval: 3 }, '2026-10-01', '2026-10-10')).toEqual(['2026-10-01', '2026-10-04', '2026-10-07', '2026-10-10']);
  });
  test('cada 3 semanas', () => {
    expect(occurrencesBetween({ fecha: '2026-10-01', recurrencia: 'semanal', recurrence_interval: 3 }, '2026-10-01', '2026-11-30')).toEqual(['2026-10-01', '2026-10-22', '2026-11-12']);
  });
  test('cada 3 meses conserva el día original en meses cortos', () => {
    expect(occurrencesBetween({ fecha: '2026-08-31', recurrencia: 'mensual', recurrence_interval: 3 }, '2026-08-01', '2027-03-01')).toEqual(['2026-08-31', '2026-11-30', '2027-02-28']);
  });
  test('cada 2 años ajusta el 29 de febrero sin perderlo', () => {
    expect(occurrencesBetween({ fecha: '2024-02-29', recurrencia: 'anual', recurrence_interval: 2 }, '2024-01-01', '2028-12-31')).toEqual(['2024-02-29', '2026-02-28', '2028-02-29']);
  });
  test('editar recurrencias antiguas conserva sus intervalos', () => {
    expect(recurrenceSettings({ recurrencia: 'quincenal' })).toEqual({ unit: 'semanal', interval: 2 });
    expect(recurrenceSettings({ recurrencia: 'semestral' })).toEqual({ unit: 'mensual', interval: 6 });
  });
  test('rechaza intervalos cero, negativos o fraccionarios', () => {
    for (const recurrence_interval of [0, -2, 1.5]) expect(occurrencesBetween({ fecha: '2026-10-01', recurrencia: 'diaria', recurrence_interval }, '2026-10-01', '2026-10-31')).toEqual([]);
  });
  test('semanal repite cada 7 días', () => {
    expect(occurrencesBetween({ fecha: '2026-10-05', recurrencia: 'semanal' }, '2026-10-01', '2026-10-31'))
      .toEqual(['2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26']);
  });
  test('quincenal repite cada 14 días', () => {
    expect(occurrencesBetween({ fecha: '2026-09-28', recurrencia: 'quincenal' }, '2026-10-01', '2026-10-31'))
      .toEqual(['2026-10-12', '2026-10-26']);
  });
  test('mensual el día 31 cae al último día en meses cortos', () => {
    expect(occurrencesBetween({ fecha: '2026-01-31', recurrencia: 'mensual' }, '2026-02-01', '2026-02-28'))
      .toEqual(['2026-02-28']);
  });
  test('semestral repite cada 6 meses', () => {
    expect(occurrencesBetween({ fecha: '2026-01-10', recurrencia: 'semestral' }, '2026-01-01', '2027-12-31'))
      .toEqual(['2026-01-10', '2026-07-10', '2027-01-10', '2027-07-10']);
  });
  test('anual y diaria', () => {
    expect(occurrencesBetween({ fecha: '2025-03-01', recurrencia: 'anual' }, '2026-01-01', '2026-12-31')).toEqual(['2026-03-01']);
    expect(occurrencesBetween({ fecha: '2026-10-30', recurrencia: 'diaria' }, '2026-10-01', '2026-10-31')).toEqual(['2026-10-30', '2026-10-31']);
  });
  test('respeta la fecha de fin y no ocurre antes del inicio', () => {
    expect(occurrencesBetween({ fecha: '2026-10-05', recurrencia: 'semanal', fecha_fin_recurrencia: '2026-10-15' }, '2026-09-01', '2026-10-31'))
      .toEqual(['2026-10-05', '2026-10-12']);
  });
});
