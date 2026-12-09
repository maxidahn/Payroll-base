// Finalización de periodo de prueba (Art. 39-A LFT)
export const PERIODO_PRUEBA_MOTIVOS = [
  'No acreditó las habilidades requeridas durante el periodo de prueba',
  'No cumple con el perfil que requiere la posición',
] as const;

export const PERIODO_PRUEBA_DIAS_LIMITE = 30;

/** Días naturales entre ingreso y fecha de terminación (fechas YYYY-MM-DD o Date). */
export function diasDesdeIngreso(fechaIngreso: string, fechaFin: Date): number {
  const ingreso = new Date(`${fechaIngreso.slice(0, 10)}T12:00:00`);
  const fin = new Date(fechaFin);
  fin.setHours(12, 0, 0, 0);
  return Math.round((fin.getTime() - ingreso.getTime()) / 86400000);
}

export function excedePeriodoPrueba(fechaIngreso: string, fechaFin: Date): boolean {
  return diasDesdeIngreso(fechaIngreso, fechaFin) > PERIODO_PRUEBA_DIAS_LIMITE;
}

/** Fin de periodo de prueba no genera indemnización ni prima de antigüedad. */
export const PERIODO_PRUEBA_INDEMNIZACION = { indemnizacion_3_meses: 0, prima_antiguedad: 0 } as const;

export function tipoLiquidacionLabel(tipo: string): string {
  if (tipo === 'renuncia') return 'Renuncia';
  if (tipo === 'periodo_prueba') return 'Fin de periodo de prueba';
  return 'Desvinculación';
}
