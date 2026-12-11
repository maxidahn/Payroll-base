import { describe, expect, test } from 'bun:test';
import { collectHistoryRows, periodLabel, historySection } from './historyView.ts';

describe('Quincenas de Historial', () => {
  test('el historial de pagos patronales conserva su sección al abrir su enlace', () => {
    expect(historySection('patronales')).toBe('patronales');
    expect(historySection(null)).toBe('payroll');
  });
  test('Q1 abarca del 1 al 15', () => { expect(periodLabel('2026-10-Q1')).toBe('1–15 de octubre de 2026'); });
  test('Q2 abarca del 16 al último día del mes', () => { expect(periodLabel('2026-10-Q2')).toBe('16–31 de octubre de 2026'); });
  test('Q2 respeta febrero bisiesto', () => { expect(periodLabel('2028-02-Q2')).toBe('16–29 de febrero de 2028'); });
  test('La consulta completa no se limita a la página visible', async () => {
    const source = Array.from({ length: 1032 }, (_, id) => ({ id }));
    const rows = await collectHistoryRows(async (from, to) => ({ data: source.slice(from, to + 1), error: null }));
    expect(rows.length).toBe(1032);
    expect(rows[1031].id).toBe(1031);
  });
  test('Los errores impiden imprimir un conjunto incompleto', async () => {
    await expect(collectHistoryRows(async () => ({ data: null, error: new Error('denied') }))).rejects.toThrow('denied');
  });
});