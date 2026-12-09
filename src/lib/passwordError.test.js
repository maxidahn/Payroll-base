import { test, expect } from 'bun:test';
import { isWeakPasswordError } from './passwordError.ts';
test('detecta contraseña filtrada', () => {
  expect(isWeakPasswordError({ code: 'weak_password' })).toBe(true);
  expect(isWeakPasswordError({ message: 'Password is known to be weak and easy to guess' })).toBe(true);
  expect(isWeakPasswordError({ message: 'same as old' })).toBe(false);
});
