import { describe, expect, test } from 'bun:test';
import { leaderAlertsForDate } from './calendarAlerts.ts';

const base = {
  id: 'e1',
  titulo: 'Mantenimiento',
  descripcion: null,
  hora: null,
  fecha: '2026-10-01',
  recurrencia: 'ninguna',
  fecha_fin_recurrencia: null,
  recurrence_interval: 1,
  sucursales: null,
  sucursal: null,
  alerta_lideres: true,
};

describe('Calendario: alertas para líderes de sucursal', () => {
  test('avisa el día del evento cuando aplica a todas las sucursales', () => {
    expect(leaderAlertsForDate([base], '2026-10-01', 'Centro')).toHaveLength(1);
  });
  test('no avisa en otra fecha', () => {
    expect(leaderAlertsForDate([base], '2026-10-02', 'Centro')).toHaveLength(0);
  });
  test('no avisa si el evento no tiene la alerta activada', () => {
    expect(leaderAlertsForDate([{ ...base, alerta_lideres: false }], '2026-10-01', 'Centro')).toHaveLength(0);
  });
  test('solo avisa a las sucursales seleccionadas', () => {
    const ev = { ...base, sucursales: ['Norte'] };
    expect(leaderAlertsForDate([ev], '2026-10-01', 'Norte')).toHaveLength(1);
    expect(leaderAlertsForDate([ev], '2026-10-01', 'Centro')).toHaveLength(0);
    expect(leaderAlertsForDate([ev], '2026-10-01', undefined)).toHaveLength(0);
  });
  test('respeta la recurrencia con intervalo', () => {
    const ev = { ...base, recurrencia: 'semanal', recurrence_interval: 2 };
    expect(leaderAlertsForDate([ev], '2026-10-15', 'Centro')).toHaveLength(1);
    expect(leaderAlertsForDate([ev], '2026-10-08', 'Centro')).toHaveLength(0);
  });
});
