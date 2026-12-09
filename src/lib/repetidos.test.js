import { describe, test, expect } from 'bun:test';
import { detectarRepetidos, ordenarRepetidos, accionEliminarInsumo } from './repetidos';

const item = (id, nombre, extra = {}) => ({ id, nombre, activo: true, ...extra });

describe('repetidos del catálogo', () => {
  test('Pistache y Pistacho no se agrupan automáticamente', () => {
    expect(detectarRepetidos([item('1', 'Pistache'), item('2', 'Pistacho')]).size).toBe(0);
  });
  test('Oregano de dos proveedores sí se agrupa, ignorando acentos y mayúsculas', () => {
    const r = detectarRepetidos([item('1', 'Orégano', { supplier_id: 'a' }), item('2', 'OREGANO', { supplier_id: 'b' })]);
    expect(r.size).toBe(2);
    expect(r.get('1')?.grupo).toBe(r.get('2')?.grupo);
  });
  test('Fresas y Fresa se agrupan y se conserva el nombre más corto', () => {
    const r = detectarRepetidos([item('1', 'Fresas'), item('2', 'Fresa')]);
    expect(r.size).toBe(2);
    expect(r.get('1')?.conserva.id).toBe('2');
    expect(r.get('1')?.sobra).toBe(true);
  });
  test('repetido_de agrupa Sesamo con Ajonjoli blanco y conserva el destino', () => {
    const r = detectarRepetidos([item('1', 'Sesamo', { repetido_de: '2', costeo_articulo_id: 33 }), item('2', 'Ajonjoli blanco')]);
    expect(r.size).toBe(2);
    expect(r.get('1')?.conserva.id).toBe('2');
    expect(r.get('2')?.sobra).toBe(false);
  });
  test('un inactivo no cuenta en la coincidencia por nombre', () => {
    expect(detectarRepetidos([item('1', 'Fresas'), item('2', 'Fresa', { activo: false })]).size).toBe(0);
  });
  test('el vínculo explícito sigue identificando un insumo inactivo', () => {
    const r = detectarRepetidos([item('1', 'Sesamo', { repetido_de: '2', activo: false }), item('2', 'Ajonjoli blanco')]);
    expect(r.get('1')?.conserva.id).toBe('2');
  });
  test('sin destino explícito se conserva el que tiene costeo aunque sea más largo', () => {
    const r = detectarRepetidos([item('1', 'Fresa'), item('2', 'Fresas', { costeo_articulo_id: 42 })]);
    expect(r.get('1')?.conserva.id).toBe('2');
  });
  test('normaliza puntuación y plural es por palabra', () => {
    expect(detectarRepetidos([item('1', 'Limones! rojos'), item('2', 'Limon rojo')]).size).toBe(2);
  });
  test('une coincidencias y vínculos transitivamente sin separar grupos', () => {
    const items = [item('1', 'Sesamo', { repetido_de: '2' }), item('2', 'Ajonjoli blanco'), item('3', 'Sésamo')];
    const r = detectarRepetidos(items);
    expect(new Set([...r.values()].map(it => it.grupo)).size).toBe(1);
    expect(r.get('3')?.conserva.id).toBe('2');
  });
  test('ordena grupos por su conservado, conservado primero, y resto en orden original', () => {
    const items = [item('x', 'Zumo'), item('1', 'Fresas'), item('3', 'Sesamo', { repetido_de: '4' }), item('y', 'Agua'), item('2', 'Fresa'), item('4', 'Ajonjoli blanco')];
    expect(ordenarRepetidos(items, detectarRepetidos(items)).map(it => it.id)).toEqual(['4', '3', '2', '1', 'x', 'y']);
    expect(items[0].id).toBe('x');
  });
  test('un insumo con pedidos se desactiva, nunca se borra', () => {
    expect(accionEliminarInsumo(3)).toBe('desactivar');
  });
  test('un insumo sin pedidos se puede borrar tras confirmar', () => {
    expect(accionEliminarInsumo(0)).toBe('eliminar');
  });
});