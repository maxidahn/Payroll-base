import { describe, expect, test } from 'bun:test';
import { calendarProviderId } from './calendarProvider.ts';

describe('Calendario: proveedor opcional', () => {
  test('permite guardar o quitar la relación sin proveedor', () => {
    expect(calendarProviderId('ninguno')).toBeNull();
    expect(calendarProviderId('')).toBeNull();
  });
  test('conserva el contacto elegido', () => {
    const id = 'b47d9cd4-69d1-4d02-a65f-4e051a7ff0f8';
    expect(calendarProviderId(id)).toBe(id);
  });
});