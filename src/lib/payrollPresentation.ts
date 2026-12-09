/** Presentation-only timeline, oldest first, ending at the selected period. */
export function recentPayrollPeriods(period: string): string[] {
  const match = /^(\d{4})-(\d{2})-Q([12])$/.exec(period);
  if (!match) return [];
  const index = Number(match[1]) * 24 + (Number(match[2]) - 1) * 2 + Number(match[3]) - 1;
  return Array.from({ length: 6 }, (_, offset) => {
    const n = index - 5 + offset;
    return `${Math.floor(n / 24)}-${String(Math.floor((n % 24) / 2) + 1).padStart(2, '0')}-Q${n % 2 + 1}`;
  });
}

export function payrollTrendPoints(periods: string[], rows: { periodo: string; total_pagar: number | string | null }[]) {
  const sums = new Map<string, number>();
  rows.forEach(row => sums.set(row.periodo, (sums.get(row.periodo) ?? 0) + Number(row.total_pagar || 0)));
  return periods.map(periodo => ({ periodo, total: sums.get(periodo) ?? 0 }));
}

export function paymentProgressCounts(items: { pagado: boolean }[]) {
  const paid = items.filter(item => item.pagado).length;
  return { paid, total: items.length, pending: items.length - paid, percent: items.length ? paid / items.length * 100 : 0 };
}

/** Sum persisted amounts from the monthly query, including both paid and pending payrolls. */
export function monthlyPayrollTotal(rows: { total_pagar: number | string | null }[]): number {
  return rows.reduce((total, row) => total + Number(row.total_pagar || 0), 0);
}