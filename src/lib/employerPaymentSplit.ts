// Reparto de pagos patronales (IMSS, Gobierno, SAT). Solo informativo: nunca altera la nómina.

export type Institucion = 'imss' | 'gobierno' | 'sat';
export const INSTITUCIONES: { value: Institucion; label: string }[] = [
  { value: 'imss', label: 'IMSS' },
  { value: 'gobierno', label: 'Gobierno' },
  { value: 'sat', label: 'SAT' },
];
export const institucionLabel = (v: string) => INSTITUCIONES.find(i => i.value === v)?.label ?? v;

export interface SplitEmployee { id: string; salarioDeclarado: number }

/** Salario declarado ante el IMSS; vacío o cero significa "igual al salario mensual". */
export function declaredSalary(e: { salario_declarado_imss?: number | string | null; salario_mensual?: number | string | null }): number {
  const declared = Number(e.salario_declarado_imss);
  return declared > 0 ? declared : Number(e.salario_mensual) || 0;
}

const toCents = (n: number) => Math.round((Number(n) || 0) * 100);

/**
 * Reparte `total` en proporción al salario declarado, al centavo, de modo que la suma
 * siempre iguala el total. Los centavos sobrantes van a los mayores residuos.
 * Si nadie tiene salario declarado, se reparte en partes iguales.
 */
export function splitEmployerPayment(total: number, employees: SplitEmployee[]): Record<string, number> {
  const out: Record<string, number> = {};
  if (!employees.length) return out;
  const totalCents = Math.max(0, toCents(total));
  const weights = employees.map(e => Math.max(0, Number(e.salarioDeclarado) || 0));
  const sum = weights.reduce((a, b) => a + b, 0);
  const effective = sum > 0 ? weights : employees.map(() => 1);
  const effectiveSum = sum > 0 ? sum : employees.length;
  const exact = effective.map(w => (totalCents * w) / effectiveSum);
  const floors = exact.map(Math.floor);
  let rest = totalCents - floors.reduce((a, b) => a + b, 0);
  const order = exact.map((x, i) => ({ i, frac: x - floors[i] })).sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const { i } of order) { if (rest <= 0) break; floors[i] += 1; rest -= 1; }
  employees.forEach((e, i) => { out[e.id] = floors[i] / 100; });
  return out;
}

/** Igual que el reparto normal, pero respeta los importes fijados a mano y reparte el resto entre los demás. */
export function splitWithOverrides(total: number, employees: SplitEmployee[], overrides: Record<string, number>): Record<string, number> {
  const fixed = employees.filter(e => overrides[e.id] !== undefined);
  const free = employees.filter(e => overrides[e.id] === undefined);
  const fixedCents = fixed.reduce((a, e) => a + toCents(overrides[e.id]), 0);
  const out = splitEmployerPayment(Math.max(0, (toCents(total) - fixedCents) / 100), free);
  fixed.forEach(e => { out[e.id] = toCents(overrides[e.id]) / 100; });
  return out;
}

/** El reparto es válido cuando no hay negativos y la suma iguala el total del comprobante. */
export function splitDifference(total: number, amounts: Record<string, number>): number {
  return (toCents(total) - Object.values(amounts).reduce((a, n) => a + toCents(n), 0)) / 100;
}

/** El pago aparece en el recibo de la segunda quincena del mes en que se paga. */
export function receiptPeriodFor(fechaPago: string): string {
  const m = /^(\d{4})-(\d{2})/.exec(fechaPago || '');
  return m ? `${m[1]}-${m[2]}-Q2` : '';
}

/** Mes inicial del registro, independiente de la fecha del comprobante. */
export function currentEmployerPaymentMonth(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit' }).formatToParts(now);
  return `${parts.find(p => p.type === 'year')?.value}-${parts.find(p => p.type === 'month')?.value}`;
}

export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export function receiptPeriodLabel(periodo: string): string {
  const m = /^(\d{4})-(\d{2})/.exec(periodo || '');
  return m ? `${MESES[Number(m[2]) - 1]} ${m[1]}` : periodo;
}

export interface ContributionRow { employee_id: string; payment_id: string; institucion: string; concepto: string | null; monto: number }
export interface ContributionGroup { institucion: string; label: string; total: number; lines: { concepto: string; monto: number }[] }

/** Agrupa las líneas de un empleado por institución para el detalle y el PDF del recibo. */
export function groupContributions(rows: ContributionRow[]): ContributionGroup[] {
  const groups: ContributionGroup[] = [];
  for (const inst of INSTITUCIONES) {
    const mine = rows.filter(r => r.institucion === inst.value);
    if (!mine.length) continue;
    const lines: Record<string, number> = {};
    mine.forEach(r => { if (r.concepto) lines[r.concepto] = toCents(lines[r.concepto] || 0) / 100 + Number(r.monto); });
    groups.push({
      institucion: inst.value, label: inst.label,
      total: toCents(mine.reduce((a, r) => a + Number(r.monto), 0)) / 100,
      lines: Object.entries(lines).map(([concepto, monto]) => ({ concepto, monto: toCents(monto) / 100 })),
    });
  }
  return groups;
}
