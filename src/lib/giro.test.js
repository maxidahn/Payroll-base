import { describe, expect, test } from 'bun:test';
import { CATEGORIA_DEL_GIRO, GIROS, GIRO_OTRO, categoriasParaGiro, giroDe, nombreGiro } from './giro';
import { PEDIDO_POR_ENCARGO } from './cotizacionEvento';

describe('giro de la empresa', () => {
  test('sin giro o con uno desconocido se usa el vocabulario neutro', () => {
    for (const e of [null, {}, { giro: '' }, { giro: 'no-existe' }]) {
      const g = giroDe(e);
      expect(g.clave).toBe(GIRO_OTRO);
      expect(g.catalogo).toBe('Catálogo');
      expect(g.cotizacion.conPersonas).toBe(false);
      expect(g.propinas).toBe(false);
    }
  });

  test('cada giro trae lo que las pantallas necesitan', () => {
    const claves = new Set();
    for (const g of GIROS) {
      expect(claves.has(g.clave)).toBe(false);
      claves.add(g.clave);
      expect(g.nombre && g.catalogo && g.articulo).toBeTruthy();
      expect(g.ejemplosCatalogo.length).toBeGreaterThan(0);
      expect(g.cotizacion.tipos).toContain(PEDIDO_POR_ENCARGO);
      expect(g.cotizacion.tipos).toContain('Otro');
      expect(g.reconocimiento.label && g.reconocimiento.emoji).toBeTruthy();
    }
    expect(GIROS[GIROS.length - 1].clave).toBe(GIRO_OTRO);
  });

  test('una cafetería habla de menú y eventos; una ferretería, de catálogo y pedidos', () => {
    const cafe = giroDe({ giro: 'cafeteria' });
    expect([cafe.catalogo, cafe.articulo, cafe.cotizacion.conPersonas, cafe.propinas]).toEqual(['Menú', 'Alimento', true, true]);
    const ferre = giroDe({ giro: 'ferreteria' });
    expect([ferre.catalogo, ferre.articulo, ferre.cotizacion.conPersonas, ferre.propinas]).toEqual(['Catálogo', 'Producto', false, false]);
    expect(ferre.cotizacion.tipos).toContain('Obra o proyecto');
    expect(giroDe({ giro: 'taller' }).articulo).toBe('Servicio');
  });

  test('el nombre a mostrar respeta lo escrito en «Otro»', () => {
    expect(nombreGiro({ giro: 'zapateria' })).toBe('Zapatería');
    expect(nombreGiro({ giro: 'otro', giro_otro: ' Vivero ' })).toBe('Vivero');
    expect(nombreGiro({ giro: 'otro' })).toBe('Otro');
    expect(nombreGiro({})).toBe('');
  });

  test('la categoría del giro cambia de nombre solo si sigue de fábrica', () => {
    const base = [{ key: 'teamwork', label: 'Trabajo en equipo', emoji: '🤝' }, { key: CATEGORIA_DEL_GIRO, label: 'Excelencia en el servicio', emoji: '⭐' }];
    const ferre = categoriasParaGiro(base, giroDe({ giro: 'ferreteria' }));
    expect(ferre[1]).toEqual({ key: CATEGORIA_DEL_GIRO, label: 'Excelencia en mostrador', emoji: '🔧' });
    expect(ferre[0]).toEqual(base[0]);
    // De un giro a otro también cambia…
    expect(categoriasParaGiro(ferre, giroDe({ giro: 'cafeteria' }))[1].label).toBe('Excelencia en barra');
    // …pero un nombre puesto por el administrador se respeta.
    const editada = [{ key: CATEGORIA_DEL_GIRO, label: 'El crack del mes', emoji: '🏆' }];
    expect(categoriasParaGiro(editada, giroDe({ giro: 'cafeteria' }))).toEqual(editada);
  });
});
