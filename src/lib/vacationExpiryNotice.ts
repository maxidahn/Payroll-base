import type { VacationCycle } from './vacationBalance';

/**
 * Fecha desde la que el historial de vacaciones registradas está completo (confirmada por el dueño).
 * Los ciclos cuyo plazo venció antes no se pueden comprobar con los registros del sistema,
 * así que no se muestran como días vencidos ni como «Revisión legal». Solo afecta lo que se
 * muestra: saldos, días tomados y liquidaciones no dependen de esta fecha.
 */
export const VACATION_HISTORY_COMPLETE_SINCE = '2026-01-01';

/** Ciclo vencido antes de que el historial fuera completo: no se puede afirmar que quedó sin gozar. */
export const expiredBeforeReliableHistory = (cycle: VacationCycle) =>
  cycle.status === 'revisar' && cycle.expiresOn < VACATION_HISTORY_COMPLETE_SINCE;

/** Ciclos con días por mostrar en «Días por empleado» del administrador. */
export const visibleVacationCycles = (cycles: VacationCycle[]) =>
  cycles.filter(cycle => cycle.available > 0 && !expiredBeforeReliableHistory(cycle));

/** Ciclos que generan el aviso de plazo vencido en el portal del empleado. */
export const expiredVacationCycles = (cycles: VacationCycle[]) =>
  visibleVacationCycles(cycles).filter(cycle => cycle.status === 'revisar');
