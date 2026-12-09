import { describe, it, expect } from 'vitest';
import { MANUALS, visibleManuals } from './academia';

const ids = (l) => l.map((m) => m.id);

describe('academia visibility', () => {
  it('admins see every manual', () => expect(visibleManuals(MANUALS, null, true)).toHaveLength(MANUALS.length));
  it('employee without permissions sees only general manuals', () =>
    expect(ids(visibleManuals(MANUALS, {}, false))).toEqual(['primeros-pasos', 'asistencia', 'solicitudes', 'kudos', 'documentos-perfil']));
  const cases = [
    ['es_lider_sucursal', 'lider'],
    ['puede_pedir_insumos', 'pedir-insumos'],
    ['puede_comprar_insumos', 'comprar-insumos'],
    ['puede_cargar_compras', 'compras'],
    ['puede_generar_cotizaciones', 'cotizaciones'],
    ['puede_ver_proveedores', 'proveedores'],
  ];
  for (const [perm, id] of cases) {
    it(`${perm} unlocks ${id}`, () => {
      expect(ids(visibleManuals(MANUALS, { [perm]: true }, false))).toContain(id);
      expect(ids(visibleManuals(MANUALS, { [perm]: false }, false))).not.toContain(id);
    });
  }
  it('employees never see staff/admin guides even with every permission', () => {
    const all = { es_lider_sucursal: true, puede_pedir_insumos: true, puede_comprar_insumos: true, puede_cargar_compras: true, puede_generar_cotizaciones: true, puede_ver_proveedores: true };
    const v = ids(visibleManuals(MANUALS, all, false));
    for (const id of ['tickets-aprobar', 'fin-periodo-prueba', 'vacaciones-permisos-inicio']) expect(v).not.toContain(id);
  });
  it('HR sees staff guides but not admin-only ones', () => {
    const v = ids(visibleManuals(MANUALS, null, true, false));
    expect(v).toContain('fin-periodo-prueba');
    expect(v).not.toContain('tickets-aprobar');
  });
  it('payroll receipts manual is not offered', () => expect(ids(MANUALS).some((i) => i.includes('recibo'))).toBe(false));
});
