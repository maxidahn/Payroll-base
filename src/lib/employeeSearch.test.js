import { describe, expect, test } from 'bun:test';
import { matchesEmployeeSearch } from './employeeSearch.ts';

const employee = { nombre: 'Juan', apellido: 'Pérez', puesto: 'Líder de sucursal', employee_number: 53 };
describe('Búsqueda de empleados', () => {
  test('encuentra nombre completo', () => expect(matchesEmployeeSearch(employee, 'Juan Pérez')).toBe(true));
  test('ignora mayúsculas y acentos', () => expect(matchesEmployeeSearch(employee, 'JUAN PEREZ')).toBe(true));
  test('acepta palabras en cualquier orden', () => expect(matchesEmployeeSearch(employee, 'perez juan')).toBe(true));
  test('encuentra puesto', () => expect(matchesEmployeeSearch(employee, 'sucursal lider')).toBe(true));
  test('encuentra número de empleado', () => expect(matchesEmployeeSearch(employee, '53')).toBe(true));
  test('combina nombre, puesto y número', () => expect(matchesEmployeeSearch(employee, '53 lider juan')).toBe(true));
  test('exige todas las palabras', () => expect(matchesEmployeeSearch(employee, 'Juan García')).toBe(false));
  test('tolera espacios y datos vacíos', () => {
    expect(matchesEmployeeSearch(employee, '  juan   perez  ')).toBe(true);
    expect(matchesEmployeeSearch({ ...employee, apellido: null, employee_number: null }, '53')).toBe(false);
  });
});