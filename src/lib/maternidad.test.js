import { describe, it, expect } from 'vitest';
import { fechaRegreso, descuentosMaternidad } from './maternidad';

describe('licencia maternidad', () => {
  it('84 días desde 28/10/2026 regresa el 20/01/2027', () => {
    expect(fechaRegreso('2026-10-28', 84)).toBe('2027-01-20');
  });
  it('La empresa al 100% no genera descuentos', () => {
    expect(descuentosMaternidad('2026-10-28', 84, 9000, 100)).toEqual([]);
  });
  it('La empresa al 0%: quincena completa descuenta media mensualidad y parcial por día', () => {
    const t = descuentosMaternidad('2026-10-28', 84, 9000, 0);
    expect(t[0]).toMatchObject({ inicioQ: '2026-10-16', dias: 4, monto: 1200 });
    expect(t[1]).toMatchObject({ inicioQ: '2026-11-01', monto: 4500 });
    expect(t.at(-1)).toMatchObject({ inicioQ: '2027-01-16', dias: 4, monto: 1200 });
  });
  it('La empresa al 40% descuenta el 60% de cada tramo', () => {
    expect(descuentosMaternidad('2026-10-28', 84, 9000, 40)[1].monto).toBe(2700);
  });
});
