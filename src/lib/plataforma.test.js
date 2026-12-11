import { describe, expect, test } from 'bun:test';
import { avisoDe, leerEstado, sinAcceso, soloLectura } from './plataforma';

const hoy = new Date('2026-12-11T12:00:00Z');

describe('estado de la suscripción en pantalla', () => {
  test('lo que no se entiende cuenta como ACTIVA', () => {
    for (const d of [null, undefined, {}, { estado: 'RARO' }, 'x']) expect(leerEstado(d).estado).toBe('ACTIVA');
    expect(leerEstado({ estado: 'SUSPENDIDA', nota: 'n', es_admin: true })).toEqual({ estado: 'SUSPENDIDA', nota: 'n', prueba_hasta: null, pagado_hasta: null, es_admin: true });
    expect(leerEstado({ estado: 'ACTIVA', es_admin: 'sí' }).es_admin).toBe(null);
  });

  test('activa no muestra nada a nadie', () => {
    expect(avisoDe(leerEstado({ estado: 'ACTIVA' }), { esAdmin: true, hoy }).tipo).toBe('ninguno');
    expect(avisoDe(leerEstado({ estado: 'ACTIVA' }), { esAdmin: false, hoy }).tipo).toBe('ninguno');
  });

  test('la prueba solo avisa al administrador y solo en la última semana', () => {
    const en = (dias) => leerEstado({ estado: 'PRUEBA', prueba_hasta: new Date(hoy.getTime() + dias * 86_400_000).toISOString() });
    expect(avisoDe(en(20), { esAdmin: true, hoy }).tipo).toBe('ninguno');
    expect(avisoDe(en(3), { esAdmin: true, hoy })).toEqual({ tipo: 'franja', tono: 'info', texto: 'Tu periodo de prueba termina en 3 días.' });
    expect(avisoDe(en(1), { esAdmin: true, hoy }).texto).toContain('mañana');
    expect(avisoDe(en(3), { esAdmin: false, hoy }).tipo).toBe('ninguno');
    expect(avisoDe(leerEstado({ estado: 'PRUEBA' }), { esAdmin: true, hoy }).tipo).toBe('ninguno');
  });

  test('el pago pendiente solo se le dice al administrador', () => {
    const e = leerEstado({ estado: 'GRACIA', nota: 'Factura de diciembre' });
    const admin = avisoDe(e, { esAdmin: true, hoy });
    expect(admin.tipo).toBe('franja');
    expect(admin.tono).toBe('alerta');
    expect(admin.texto).toContain('Factura de diciembre');
    expect(avisoDe(e, { esAdmin: false, hoy }).tipo).toBe('ninguno');
  });

  test('suspendida avisa a todos, sin hablarle de pagos al equipo', () => {
    const e = leerEstado({ estado: 'SUSPENDIDA', nota: 'Dos meses sin pago' });
    expect(soloLectura(e)).toBe(true);
    expect(sinAcceso(e)).toBe(false);
    const admin = avisoDe(e, { esAdmin: true, hoy });
    const equipo = avisoDe(e, { esAdmin: false, hoy });
    expect(admin.tono).toBe('grave');
    expect(admin.texto).toContain('Dos meses sin pago');
    expect(equipo.tipo).toBe('franja');
    expect(equipo.texto).not.toContain('pago');
    expect(equipo.texto).not.toContain('Note Solutions');
  });

  test('bloqueada y cancelada cierran la aplicación', () => {
    for (const estado of ['BLOQUEADA', 'CANCELADA']) {
      const e = leerEstado({ estado, nota: 'x' });
      expect(sinAcceso(e)).toBe(true);
      expect(avisoDe(e, { esAdmin: true, hoy }).tipo).toBe('cierre');
      const equipo = avisoDe(e, { esAdmin: false, hoy });
      expect(equipo.tipo).toBe('cierre');
      expect(equipo.texto).not.toContain('Motivo');
    }
  });
});
