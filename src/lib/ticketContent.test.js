import { describe, expect, test } from 'bun:test';
import { contentBaseUnit, compatibleContentUnits, contentToBase, contentFromBase, ticketUnitCost } from './ticketContent.ts';

describe('Contenido de tickets en unidad base', () => {
  test('400 g se guardan como 0.4 kg', () => {
    expect(contentToBase(400, 'g', 'kg')).toBe(0.4);
  });
  test('400 ml se guardan como 0.4 L', () => {
    expect(contentToBase(400, 'ml', 'L')).toBe(0.4);
  });
  test('una charola de 400 g por $75 cuesta $187.50/kg', () => {
    expect(ticketUnitCost(75, 1, contentToBase(400, 'g', 'kg'))).toBe(187.5);
  });
  test('el costo considera todas las unidades compradas', () => {
    expect(ticketUnitCost(150, 2, 0.4)).toBe(187.5);
  });
  test('el selector inicia con la unidad del padre; sin padre kg', () => {
    expect(['kg', 'L', 'pza', null].map(contentBaseUnit)).toEqual(['kg', 'L', 'pza', 'kg']);
  });
  test('peso solo g/kg, volumen solo ml/L y piezas solo pza', () => {
    expect(compatibleContentUnits('kg')).toEqual(['g', 'kg']);
    expect(compatibleContentUnits('L')).toEqual(['ml', 'L']);
    expect(compatibleContentUnits('pza')).toEqual(['pza']);
  });
  test('las combinaciones incompatibles nunca se convierten', () => {
    for (const [unit, base] of [['ml', 'kg'], ['g', 'L'], ['kg', 'pza']]) {
      expect(() => contentToBase(400, unit, base)).toThrow('Unidad incompatible');
    }
  });
  test('tickets antiguos ya en base quedan iguales', () => {
    for (const unit of ['kg', 'L', 'pza']) expect(contentToBase(0.4, unit, unit)).toBe(0.4);
  });
  test('cambiar de kg a g solo cambia la captura, no el contenido guardado', () => {
    expect(contentFromBase(0.4, 'g')).toBe(400);
    expect(contentToBase(contentFromBase(0.4, 'g'), 'g', 'kg')).toBe(0.4);
  });
  test('contenido vacío no crea un costo y valores inválidos se rechazan', () => {
    expect(contentToBase(null, 'kg', 'kg')).toBeNull();
    expect(ticketUnitCost(75, 1, null)).toBeNull();
    for (const value of [-1, Infinity, NaN]) expect(() => contentToBase(value, 'g', 'kg')).toThrow();
  });
});