/** Annual statutory entitlement; UTC civil dates, inclusive service days. */
export function annualAguinaldo(monthlySalary: number, hireDate: string, year: number, contractEnd?: string | null): number {
  const start = Date.UTC(year, 0, 1);
  const end = Math.min(Date.UTC(year, 11, 31), contractEnd ? Date.parse(`${contractEnd}T00:00:00Z`) : Infinity);
  const hire = Date.parse(`${hireDate}T00:00:00Z`);
  if (!Number.isFinite(hire) || !Number.isFinite(end) || monthlySalary <= 0 || hire > end) return 0;
  const daysInYear = (Date.UTC(year + 1, 0, 1) - start) / 86400000;
  const days = Math.max(0, (end - Math.max(start, hire)) / 86400000 + 1);
  return Math.round(monthlySalary / 30 * 15 * Math.min(1, days / daysInYear));
}

export function pendingAguinaldo(payroll: { aguinaldo?: unknown; aguinaldo_pagado?: boolean | null }): number {
  return payroll.aguinaldo_pagado ? 0 : Number(payroll.aguinaldo || 0);
}

/** Fortnight of December that carries the aguinaldo: Q1 from 2026 on; Q2 only for periods before 2026. */
export function aguinaldoQuincena(year: number): 1 | 2 {
  return year >= 2026 ? 1 : 2;
}

/** True when `periodo` ("YYYY-12-Qn") is the fortnight where that year's aguinaldo is paid. */
export function isAguinaldoPeriod(periodo: string): boolean {
  const [y, m, q] = String(periodo).split('-');
  return Number(m) === 12 && Number(String(q).replace('Q', '')) === aguinaldoQuincena(Number(y));
}
