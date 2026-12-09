// Fechas guardadas como solo-fecha ('AAAA-MM-DD') leídas como día local, nunca como UTC:
// new Date('2026-12-01') en México cae el 30 de noviembre por la tarde.
export const parseLocalDate = (fecha: string): Date => {
  const [year, month, day] = fecha.slice(0, 10).split('-').map(Number);
  return new Date(year, month - 1, day);
};

/**
 * Días del año de la liquidación trabajados hasta el último día laborado (ambos incluidos),
 * contados desde el ingreso o desde el 1 de enero, lo que sea posterior.
 */
export const diasTrabajadosEnAnio = (fechaIngreso: string, lastWorkDay: Date): number => {
  const ingreso = parseLocalDate(fechaIngreso);
  const startOfYear = new Date(lastWorkDay.getFullYear(), 0, 1);
  const effectiveYearStart = ingreso > startOfYear ? ingreso : startOfYear;
  return Math.floor(
    (lastWorkDay.getTime() - effectiveYearStart.getTime()) / (1000 * 60 * 60 * 24)
  ) + 1;
};
