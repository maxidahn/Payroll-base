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