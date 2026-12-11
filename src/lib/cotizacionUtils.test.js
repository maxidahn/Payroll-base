import { describe, expect, it } from 'bun:test';
import { calcularTotales } from './cotizacionUtils';

const items = [{ precio_unitario: 500, cantidad: 2 }];

describe('descuentos de cotizaciones', () => {
  it('calcula un descuento por porcentaje antes del IVA', () => {
    expect(calcularTotales(items, 10, 16, 0, 'porcentaje')).toEqual({
      subtotal: 1000,
      monto_descuento: 100,
      base_gravable: 900,
      monto_iva: 144,
      total: 1044,
    });
  });

  it('calcula un descuento de monto fijo antes del IVA', () => {
    expect(calcularTotales(items, 250, 16, 0, 'fijo')).toEqual({
      subtotal: 1000,
      monto_descuento: 250,
      base_gravable: 750,
      monto_iva: 120,
      total: 870,
    });
  });

  it('limita el descuento fijo al subtotal para evitar un total negativo', () => {
    expect(calcularTotales(items, 1500, 0, 0, 'fijo')).toEqual({
      subtotal: 1000,
      monto_descuento: 1000,
      base_gravable: 0,
      monto_iva: 0,
      total: 0,
    });
  });
});
