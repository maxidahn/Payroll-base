import { expect, test } from 'bun:test';
import { confirmationWordMatches } from './confirmation.ts';

test('eliminar todo exige escribir exactamente ELIMINAR', () => {
  expect(confirmationWordMatches('ELIMINAR', '')).toBe(false);
  expect(confirmationWordMatches('ELIMINAR', 'eliminar')).toBe(false);
  expect(confirmationWordMatches('ELIMINAR', 'ELIMINA')).toBe(false);
  expect(confirmationWordMatches('ELIMINAR', 'ELIMINAR')).toBe(true);
});
test('otras confirmaciones no requieren palabra', () => {
  expect(confirmationWordMatches(undefined, '')).toBe(true);
});