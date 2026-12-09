export interface VacationUsage {
  id?: string;
  fecha_inicio: string;
  dias: number;
  estado?: string | null;
}
export interface VacationCycle {
  year: number;
  earnedOn: string;
  grantBy: string;
  expiresOn: string;
  entitled: number;
  used: number;
  available: number;
  status: 'vigente' | 'por_conceder' | 'revisar' | 'futuro';
}

const dayMs = 86400000;
const parse = (date: string) => new Date(`${date.slice(0, 10)}T12:00:00Z`);
const iso = (date: Date) => date.toISOString().slice(0, 10);
export const mexicoToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const addMonths = (date: string, months: number) => {
  const d = parse(date);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return iso(d);
};
const anniversary = (hire: string, year: number) => addMonths(hire, year * 12);

export function vacationDaysByLaw(years: number): number {
  if (years < 1) return 0;
  if (years <= 5) return 10 + years * 2;
  return 22 + Math.floor((years - 6) / 5) * 2;
}

/** Replay approved records (including future reservations). No payroll or premium changes.
 * Elapsed ordinary prescription periods remain visible for individual legal review,
 * rather than deleting records or treating time passing as a cash settlement.
 */
export function vacationBalance(hire: string, records: VacationUsage[], asOf = mexicoToday(), reserveFuture = true) {
  if (!Number.isFinite(parse(hire).getTime()) || !Number.isFinite(parse(asOf).getTime())) throw new Error('Fecha de vacaciones inválida');
  const approved = records.filter(v => (v.estado == null || v.estado === 'aprobado') && v.dias > 0 && (reserveFuture || v.fecha_inicio <= asOf))
    .sort((a, b) => a.fecha_inicio.localeCompare(b.fecha_inicio) || (a.id || '').localeCompare(b.id || ''));
  let years = Math.max(0, parse(asOf).getUTCFullYear() - parse(hire).getUTCFullYear());
  if (anniversary(hire, years) > asOf) years = Math.max(0, years - 1);
  const latest = approved.reduce((date, v) => v.fecha_inicio > date ? v.fecha_inicio : date, asOf);
  // Extra cycles absorb explicitly approved advances without losing their debt.
  const maxYears = Math.max(years, parse(latest).getUTCFullYear() - parse(hire).getUTCFullYear())
    + Math.ceil(approved.reduce((n, v) => n + v.dias, 0) / 12) + 2;
  const cycles: VacationCycle[] = [];
  for (let year = 1; year <= maxYears; year++) {
    const earnedOn = anniversary(hire, year);
    // Do not retroactively enlarge cycles earned before the 2023 reform.
    const entitled = earnedOn < '2023-01-01'
      ? (year <= 4 ? 4 + year * 2 : 14 + Math.floor((year - 5) / 5) * 2)
      : vacationDaysByLaw(year);
    const grantBy = addMonths(earnedOn, 6);
    const expiresOn = addMonths(earnedOn, 18);
    cycles.push({ year, earnedOn, grantBy, expiresOn, entitled, used: 0, available: entitled,
      status: earnedOn > asOf ? 'futuro' : expiresOn < asOf ? 'revisar' : grantBy < asOf ? 'por_conceder' : 'vigente' });
  }
  for (const usage of approved) {
    let days = usage.dias;
    // Oldest eligible earned balance first; excess is an advance on future cycles.
    for (const cycle of cycles) {
      if (cycle.expiresOn < usage.fecha_inicio || cycle.available <= 0) continue;
      const consumed = Math.min(days, cycle.available);
      cycle.used += consumed;
      cycle.available -= consumed;
      days -= consumed;
      if (days === 0) break;
    }
  }
  const earned = cycles.filter(c => c.status !== 'futuro');
  const live = earned.filter(c => c.status !== 'revisar');
  const sum = (rows: VacationCycle[], key: 'entitled' | 'used' | 'available') => rows.reduce((n, c) => n + c[key], 0);
  const advanceDays = sum(cycles.filter(c => c.status === 'futuro'), 'used');
  const currentAnniversary = anniversary(hire, years);
  const nextAnniversary = anniversary(hire, years + 1);
  const elapsed = Math.max(0, (parse(asOf).getTime() - parse(currentAnniversary).getTime()) / dayMs);
  const cycleLength = (parse(nextAnniversary).getTime() - parse(currentAnniversary).getTime()) / dayMs;
  const proportional = vacationDaysByLaw(years + 1) * elapsed / cycleLength;
  return {
    years, cycles: earned, entitled: sum(live, 'entitled'), used: sum(live, 'used'),
    available: sum(live, 'available'), reviewDays: sum(earned.filter(c => c.status === 'revisar'), 'available'),
    advanceDays, nextAnniversary,
    settlementDays: Math.max(0, sum(live, 'available') + proportional - advanceDays),
  };
}