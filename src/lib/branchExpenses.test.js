import { describe, it, expect } from 'vitest';
import { validarGasto, resumenGastos, resumenPorSucursal, rangoMes, mesActualMx, mesesRecientes, liderPuedeEliminar, requiereTicketCaja, rutaComprobante } from './branchExpenses';

const base = { sucursal: 'Centro', proveedor: 'Ferretería', fecha: '2026-12-10', monto: 250, metodo_pago: 'transferencia', tieneTicketCaja: false, tieneComprobante: true };

describe('gastos de sucursal', () => {
  it('el ticket de caja solo se pide cuando el gasto fue en efectivo de caja', () => {
    expect(requiereTicketCaja('efectivo_caja')).toBe(true);
    expect(requiereTicketCaja('transferencia')).toBe(false);
    expect(requiereTicketCaja('tarjeta_credito')).toBe(false);
    expect(validarGasto(base, '2026-12-11')).toBeNull();
    expect(validarGasto({ ...base, metodo_pago: 'efectivo_caja' }, '2026-12-11')).toMatch(/ticket de caja/);
    expect(validarGasto({ ...base, metodo_pago: 'efectivo_caja', tieneTicketCaja: true }, '2026-12-11')).toBeNull();
  });

  it('exige proveedor, fecha, monto, método y comprobante; el detalle no', () => {
    expect(validarGasto({ ...base, proveedor: '  ' }, '2026-12-11')).toMatch(/proveedor/);
    expect(validarGasto({ ...base, fecha: '' }, '2026-12-11')).toMatch(/fecha/);
    expect(validarGasto({ ...base, fecha: '2026-12-12' }, '2026-12-11')).toMatch(/futura/);
    expect(validarGasto({ ...base, monto: 0 }, '2026-12-11')).toMatch(/monto/);
    expect(validarGasto({ ...base, metodo_pago: '' }, '2026-12-11')).toMatch(/método/);
    expect(validarGasto({ ...base, tieneComprobante: false }, '2026-12-11')).toMatch(/comprobante/);
    expect(validarGasto({ ...base, sucursal: '' }, '2026-12-11')).toMatch(/sucursal/);
  });

  it('el estado de cuenta separa lo retirado de caja de transferencias y tarjeta', () => {
    const rows = [
      { sucursal: 'Centro', monto: 100.1, metodo_pago: 'efectivo_caja' },
      { sucursal: 'Centro', monto: 200.2, metodo_pago: 'efectivo_caja' },
      { sucursal: 'Norte', monto: '50', metodo_pago: 'transferencia' },
      { sucursal: 'Norte', monto: 1000, metodo_pago: 'tarjeta_credito' },
    ];
    expect(resumenGastos(rows)).toEqual({ cantidad: 4, total: 1350.3, efectivo_caja: 300.3, transferencia: 50, tarjeta_credito: 1000 });
    expect(resumenPorSucursal(rows).map(r => [r.sucursal, r.total, r.efectivo_caja])).toEqual([['Norte', 1050, 0], ['Centro', 300.3, 300.3]]);
  });

  it('calcula el mes en hora de México y sus rangos', () => {
    expect(mesActualMx(new Date('2027-01-01T03:00:00Z'))).toBe('2026-12');
    expect(rangoMes('2026-12')).toEqual({ desde: '2026-12-01', hasta: '2027-01-01' });
    expect(rangoMes('2026-02')).toEqual({ desde: '2026-02-01', hasta: '2026-03-01' });
    expect(mesesRecientes('2026-02', 3)).toEqual(['2026-02', '2026-01', '2025-12']);
  });

  it('el líder solo elimina un gasto propio el mismo día de México', () => {
    const g = { employee_id: 'e1', created_at: '2026-12-11T15:00:00Z' };
    expect(liderPuedeEliminar(g, 'e1', new Date('2026-12-12T05:00:00Z'))).toBe(true); // aún 11 dic en México
    expect(liderPuedeEliminar(g, 'e1', new Date('2026-12-12T07:00:00Z'))).toBe(false);
    expect(liderPuedeEliminar(g, 'e2', new Date('2026-12-11T16:00:00Z'))).toBe(false);
    expect(liderPuedeEliminar(g, null, new Date('2026-12-11T16:00:00Z'))).toBe(false);
  });

  it('guarda cada comprobante en la carpeta de quien lo sube', () => {
    expect(rutaComprobante('u1', { name: 'Foto.JPEG', type: 'image/jpeg' }, 'abc')).toBe('u1/abc.jpeg');
    expect(rutaComprobante('u1', { name: 'archivo', type: 'application/pdf' }, 'abc')).toBe('u1/abc.pdf');
  });
});
