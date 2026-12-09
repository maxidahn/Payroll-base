import { describe, expect, it } from 'bun:test';
import { format } from 'date-fns';
import { fechaEnMes, fechaEnPeriodo, parseLocalDate } from './novedadesPeriod';

const q1 = [new Date(2026, 11, 1), new Date(2026, 11, 15)];
const q2 = [new Date(2026, 11, 16), new Date(2026, 11, 31)];

describe('resumen del período en Novedades', () => {
  it('cuenta en la primera quincena una novedad fechada el día 1', () => {
    expect(fechaEnPeriodo('2026-12-01', ...q1)).toBe(true);
    expect(fechaEnPeriodo('2026-12-15', ...q1)).toBe(true);
    expect(fechaEnPeriodo('2026-12-16', ...q1)).toBe(false);
  });
  it('cuenta en la segunda quincena una novedad fechada el día 16', () => {
    expect(fechaEnPeriodo('2026-12-16', ...q2)).toBe(true);
    expect(fechaEnPeriodo('2026-12-31', ...q2)).toBe(true);
    expect(fechaEnPeriodo('2027-01-01', ...q2)).toBe(false);
  });
  it('un adelanto del día 1 pertenece a su mes, no al anterior', () => {
    expect(fechaEnMes('2026-12-01', new Date(2026, 11, 8))).toBe(true);
    expect(fechaEnMes('2026-12-01', new Date(2026, 10, 30))).toBe(false);
  });
});

// Editar una novedad: la fecha guardada ('AAAA-MM-DD') se carga en el formulario
// como día local y, si no se toca, se vuelve a enviar idéntica (hora de México).
describe('editar una novedad sin tocar la fecha', () => {
  const idaYVuelta = (guardada) => {
    const anterior = process.env.TZ;
    process.env.TZ = 'America/Mexico_City';
    try {
      const enFormulario = parseLocalDate(guardada);
      return { dia: enFormulario.getDate(), mes: enFormulario.getMonth() + 1, enviada: format(enFormulario, 'yyyy-MM-dd') };
    } finally {
      process.env.TZ = anterior;
    }
  };
  it('una novedad del día 16 muestra 16 y envía el día 16', () => {
    expect(idaYVuelta('2026-12-16')).toEqual({ dia: 16, mes: 12, enviada: '2026-12-16' });
  });
  it('una novedad del día 1 muestra 1 y no se va al mes anterior', () => {
    expect(idaYVuelta('2026-12-01')).toEqual({ dia: 1, mes: 12, enviada: '2026-12-01' });
  });
  it('la lectura anterior (UTC) sí desplazaba la fecha en México', () => {
    const anterior = process.env.TZ;
    process.env.TZ = 'America/Mexico_City';
    try {
      expect(format(new Date('2026-12-16'), 'yyyy-MM-dd')).toBe('2026-12-15');
    } finally {
      process.env.TZ = anterior;
    }
  });
});
