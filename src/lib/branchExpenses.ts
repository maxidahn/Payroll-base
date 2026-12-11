/** Gastos de sucursal: reglas de captura y resumen del estado de cuenta. */
export const BRANCH_EXPENSES_BUCKET = 'gastos-sucursal';
export const MAX_COMPROBANTE_BYTES = 15 * 1024 * 1024;

export type MetodoPago = 'efectivo_caja' | 'transferencia' | 'tarjeta_credito';
export const METODOS_PAGO: { value: MetodoPago; label: string; corto: string }[] = [
  { value: 'efectivo_caja', label: 'Efectivo de caja', corto: 'Efectivo' },
  { value: 'transferencia', label: 'Transferencia', corto: 'Transferencia' },
  { value: 'tarjeta_credito', label: 'Tarjeta de crédito (T.C.)', corto: 'T.C.' },
];
export const metodoLabel = (m: string) => METODOS_PAGO.find(x => x.value === m)?.label ?? m;
export const metodoCorto = (m: string) => METODOS_PAGO.find(x => x.value === m)?.corto ?? m;

/** El ticket de caja (retiro de efectivo) solo aplica a gastos pagados con efectivo de caja. */
export const requiereTicketCaja = (metodo: string) => metodo === 'efectivo_caja';

export interface GastoCaptura {
  sucursal: string; proveedor: string; fecha: string; monto: number | string; metodo_pago: string;
  tieneTicketCaja: boolean; tieneComprobante: boolean;
}

/** Devuelve el primer problema de la captura, o null si se puede guardar. Solo el detalle es opcional. */
export function validarGasto(g: GastoCaptura, hoy: string): string | null {
  if (!g.sucursal?.trim()) return 'Elige la sucursal';
  if (!g.proveedor?.trim()) return 'Indica el gasto o proveedor';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(g.fecha || '')) return 'Indica la fecha';
  if (g.fecha > hoy) return 'La fecha no puede ser futura';
  const monto = Number(g.monto);
  if (!Number.isFinite(monto) || monto <= 0) return 'Indica un monto mayor a cero';
  if (!METODOS_PAGO.some(m => m.value === g.metodo_pago)) return 'Elige el método de pago';
  if (requiereTicketCaja(g.metodo_pago) && !g.tieneTicketCaja) return 'Agrega el ticket de caja del retiro de efectivo';
  if (!g.tieneComprobante) return 'Agrega el comprobante del gasto';
  return null;
}

export interface GastoResumible { sucursal: string; monto: number | string; metodo_pago: string }
export interface ResumenGastos { cantidad: number; total: number; efectivo_caja: number; transferencia: number; tarjeta_credito: number }

const centavos = (n: number | string) => Math.round((Number(n) || 0) * 100);

/** Totales del período; «efectivo_caja» es todo lo retirado de la caja. Suma en centavos para no arrastrar decimales. */
export function resumenGastos(rows: GastoResumible[]): ResumenGastos {
  const c = { total: 0, efectivo_caja: 0, transferencia: 0, tarjeta_credito: 0 };
  for (const r of rows) {
    const v = centavos(r.monto);
    c.total += v;
    if (r.metodo_pago in c && r.metodo_pago !== 'total') c[r.metodo_pago as MetodoPago] += v;
  }
  return { cantidad: rows.length, total: c.total / 100, efectivo_caja: c.efectivo_caja / 100, transferencia: c.transferencia / 100, tarjeta_credito: c.tarjeta_credito / 100 };
}

/** Estado de cuenta por sucursal, de mayor a menor gasto. */
export function resumenPorSucursal(rows: GastoResumible[]): (ResumenGastos & { sucursal: string })[] {
  const grupos = new Map<string, GastoResumible[]>();
  for (const r of rows) grupos.set(r.sucursal, [...(grupos.get(r.sucursal) || []), r]);
  return [...grupos.entries()].map(([sucursal, l]) => ({ sucursal, ...resumenGastos(l) }))
    .sort((a, b) => b.total - a.total || a.sucursal.localeCompare(b.sucursal, 'es'));
}

/** Mes actual en Ciudad de México, AAAA-MM. */
export const mesActualMx = (now: Date = new Date()) => now.toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' }).slice(0, 7);

/** Rango [desde, hasta) de un mes AAAA-MM, como fechas AAAA-MM-DD. */
export function rangoMes(mes: string): { desde: string; hasta: string } {
  const [y, m] = mes.split('-').map(Number);
  const sig = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  return { desde: `${mes}-01`, hasta: `${sig}-01` };
}

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
export const mesLabel = (mes: string) => { const [y, m] = mes.split('-').map(Number); return `${MESES[m - 1]} ${y}`; };

/** Últimos `n` meses terminando en `mes`, del más reciente al más antiguo. */
export function mesesRecientes(mes: string, n = 24): string[] {
  let [y, m] = mes.split('-').map(Number);
  const out: string[] = [];
  for (let i = 0; i < n; i++) { out.push(`${y}-${String(m).padStart(2, '0')}`); m--; if (m === 0) { m = 12; y--; } }
  return out;
}

/** El líder solo borra un gasto propio el mismo día (hora de México) en que lo registró. */
export function liderPuedeEliminar(g: { employee_id: string | null; created_at: string }, employeeId: string | null, now: Date = new Date()): boolean {
  if (!employeeId || g.employee_id !== employeeId) return false;
  const dia = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });
  return dia(new Date(g.created_at)) === dia(now);
}

export function rutaComprobante(userId: string, file: { name: string; type: string }, id: string): string {
  const porNombre = /\.([a-z0-9]{2,5})$/i.exec(file.name)?.[1]?.toLowerCase();
  const ext = porNombre || (file.type === 'application/pdf' ? 'pdf' : 'jpg');
  return `${userId}/${id}.${ext}`;
}
