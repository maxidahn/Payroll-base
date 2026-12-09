// Licencia por maternidad IMSS (LSS art. 101, LFT art. 170).
// El IMSS paga el subsidio; la empresa paga el % que se capture. La parte que no
// paga la empresa se descuenta por quincena como descuento de nómina.

const DAY = 86400000;
const d = (s: string) => new Date(s + 'T12:00:00');
const iso = (x: Date) => x.toISOString().slice(0, 10);

export function fechaRegreso(inicio: string, dias: number): string {
  return iso(new Date(d(inicio).getTime() + dias * DAY));
}
export function fechaFinLicencia(inicio: string, dias: number): string {
  return iso(new Date(d(inicio).getTime() + (dias - 1) * DAY));
}

export interface TramoQuincena { fecha: string; inicioQ: string; finQ: string; dias: number; monto: number; }

export function descuentosMaternidad(inicio: string, dias: number, salarioMensual: number, pctEmpresa: number): TramoQuincena[] {
  const fin = fechaFinLicencia(inicio, dias);
  const pctNoPagado = Math.min(100, Math.max(0, 100 - pctEmpresa)) / 100;
  const diario = salarioMensual / 30;
  const out: TramoQuincena[] = [];
  let cur = d(inicio);
  while (iso(cur) <= fin) {
    const y = cur.getUTCFullYear(), m = cur.getUTCMonth(), day = cur.getUTCDate();
    const last = new Date(Date.UTC(y, m + 1, 0, 12)).getUTCDate();
    const qIni = iso(new Date(Date.UTC(y, m, day <= 15 ? 1 : 16, 12)));
    const qFin = iso(new Date(Date.UTC(y, m, day <= 15 ? 15 : last, 12)));
    const a = iso(cur) > qIni ? iso(cur) : qIni;
    const b = fin < qFin ? fin : qFin;
    const n = Math.round((d(b).getTime() - d(a).getTime()) / DAY) + 1;
    const completa = a === qIni && b === qFin;
    const base = completa ? salarioMensual / 2 : diario * n;
    const monto = Math.round(base * pctNoPagado);
    if (monto > 0) out.push({ fecha: a, inicioQ: qIni, finQ: qFin, dias: n, monto });
    cur = new Date(d(qFin).getTime() + DAY);
  }
  return out;
}
