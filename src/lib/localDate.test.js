import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { format } from 'date-fns';
import { diasTrabajadosEnAnio, parseLocalDate } from './localDate';

let anterior;
beforeAll(() => { anterior = process.env.TZ; process.env.TZ = 'America/Mexico_City'; });
afterAll(() => { process.env.TZ = anterior; });

describe('fechas guardadas como solo-fecha, en hora de México', () => {
  it('lee el mismo día que está guardado', () => {
    for (const guardada of ['2026-12-01', '2026-12-16', '2024-02-29', '2026-01-01']) {
      expect(format(parseLocalDate(guardada), 'yyyy-MM-dd')).toBe(guardada);
    }
  });
  it('la lectura anterior en UTC mostraba el día previo', () => {
    expect(format(new Date('2026-03-10'), 'yyyy-MM-dd')).toBe('2026-03-09');
    expect(parseLocalDate('2026-03-10').toLocaleDateString('es-MX')).toBe('10/3/2026');
  });
});

describe('liquidación: días trabajados en el año para el aguinaldo proporcional', () => {
  // Ingreso 10 de marzo, baja 9 de diciembre de 2026: 275 días contando ambos.
  it('cuenta 275 días a cualquier hora del día de la baja', () => {
    expect(diasTrabajadosEnAnio('2026-03-10', new Date(2026, 11, 9, 9, 0))).toBe(275);
    expect(diasTrabajadosEnAnio('2026-03-10', new Date(2026, 11, 9, 12, 0))).toBe(275);
    expect(diasTrabajadosEnAnio('2026-03-10', new Date(2026, 11, 9, 20, 0))).toBe(275);
  });
  it('la lectura anterior en UTC sumaba un día de más después de las 18:00', () => {
    const anteriorCalc = (fecha, last) => {
      const ingreso = new Date(fecha);
      const inicio = new Date(last.getFullYear(), 0, 1);
      const desde = ingreso > inicio ? ingreso : inicio;
      return Math.floor((last.getTime() - desde.getTime()) / 86400000) + 1;
    };
    expect(anteriorCalc('2026-03-10', new Date(2026, 11, 9, 20, 0))).toBe(276);
    expect(anteriorCalc('2026-03-10', new Date(2026, 11, 9, 12, 0))).toBe(275);
  });
  it('quien ingresó en años anteriores cuenta desde el 1 de enero', () => {
    expect(diasTrabajadosEnAnio('2023-06-15', new Date(2026, 11, 9, 12, 0))).toBe(343);
    expect(diasTrabajadosEnAnio('2026-01-01', new Date(2026, 0, 1, 12, 0))).toBe(1);
  });
});
