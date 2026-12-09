import { parseLocalDate } from './localDate';

export { parseLocalDate };

/** Verdadero si la fecha cae dentro del período mostrado (ambos extremos incluidos). */
export const fechaEnPeriodo = (fecha: string, startDate: Date, endDate: Date): boolean => {
  const d = parseLocalDate(fecha);
  return d >= startDate && d <= endDate;
};

/** Verdadero si la fecha pertenece al mes y año de `now`. */
export const fechaEnMes = (fecha: string, now: Date): boolean => {
  const d = parseLocalDate(fecha);
  return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
};
