import { describe, it, expect } from 'vitest';
import { excedePeriodoPrueba, PERIODO_PRUEBA_INDEMNIZACION, tipoLiquidacionLabel } from './periodoPrueba';

describe('Finalización de periodo de prueba', () => {
  it('no avisa con 30 días o menos', () => {
    expect(excedePeriodoPrueba('2026-10-01', new Date('2026-10-31T12:00:00'))).toBe(false);
  });
  it('avisa con más de 30 días', () => {
    expect(excedePeriodoPrueba('2026-10-01', new Date('2026-11-01T12:00:00'))).toBe(true);
  });
  it('sin indemnización ni prima de antigüedad', () => {
    expect(PERIODO_PRUEBA_INDEMNIZACION).toEqual({ indemnizacion_3_meses: 0, prima_antiguedad: 0 });
  });
  it('etiqueta del tipo', () => {
    expect(tipoLiquidacionLabel('periodo_prueba')).toBe('Fin de periodo de prueba');
  });
});
