import { describe, expect, test } from 'bun:test';
import { INITIAL_EMPLOYEE_SORT, sortDirectoryEmployees, toggleVisibleEmployeeSelection, employeeExportRows, employeeRowsAnimate } from './employeeDirectory.ts';

const employees = [
  { id: 'b', employee_number: 2, nombre: 'Bruno', apellido: 'Pérez', puesto: 'Barista', sucursal: 'Centro', activo: false, fecha_ingreso: '2025-06-01', salario_mensual: 12000 },
  { id: 'a', employee_number: 1, nombre: 'Ana', apellido: 'López', puesto: 'Gerente', sucursal: 'Norte', activo: true, fecha_ingreso: '2024-02-01', salario_mensual: 18000 },
];
const salary = e => e.salario_mensual;
const status = e => e.activo ? 'Activo' : 'Inactivo';
const orderedIds = sort => sortDirectoryEmployees(employees, sort, salary, status).map(e => e.id);
describe('Directorio de empleados', () => {
  test('orden inicial por nombre ascendente sin modificar la lista original', () => {
    expect(orderedIds(INITIAL_EMPLOYEE_SORT)).toEqual(['a', 'b']);
    expect(employees.map(e => e.id)).toEqual(['b', 'a']);
  });
  test('ordena cada columna en ambas direcciones', () => {
    for (const [key, ascending] of [['nombre', ['a', 'b']], ['puesto', ['b', 'a']], ['sucursal', ['b', 'a']], ['salario', ['b', 'a']], ['estado', ['a', 'b']]]) {
      expect(orderedIds({ key, direction: 'asc' })).toEqual(ascending);
      expect(orderedIds({ key, direction: 'desc' })).toEqual([...ascending].reverse());
    }
  });
  test('seleccionar todos solo afecta a los visibles y conserva otras selecciones', () => {
    const selected = new Set(['hidden']);
    const next = toggleVisibleEmployeeSelection(selected, ['a', 'b']);
    expect([...next]).toEqual(['hidden', 'a', 'b']);
    expect([...toggleVisibleEmployeeSelection(next, ['a', 'b'])]).toEqual(['hidden']);
    expect([...selected]).toEqual(['hidden']);
  });
  test('exporta solo los seleccionados con las siete columnas y salario numérico', () => {
    expect(employeeExportRows(employees, new Set(['a']), salary, status)).toEqual([
      [1, 'Ana López', 'Gerente', 'Norte', 'Activo', '2024-02-01', 18000],
    ]);
  });
  test('desactiva movimiento reducido y más de 80 filas', () => {
    expect(employeeRowsAnimate(false, 80)).toBe(true);
    expect(employeeRowsAnimate(false, 81)).toBe(false);
    expect(employeeRowsAnimate(true, 1)).toBe(false);
  });
});