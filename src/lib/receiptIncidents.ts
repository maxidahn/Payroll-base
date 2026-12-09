import { supabase } from '@/integrations/supabase/client';

/**
 * ¿El recibo omite la lista de retardos e inasistencias?
 * Se omite si el empleado no requiere asistencia o si la quincena empieza antes de la fecha
 * desde la que su sucursal lleva control de asistencia (opción por sucursal en Configuración).
 */
export const omitirIncidencias = (
  fechaInicioPeriodo: string,
  desdeSucursal: string | null | undefined,
  asistenciaRequerida: boolean | null | undefined,
) => !asistenciaRequerida || (!!desdeSucursal && fechaInicioPeriodo < desdeSucursal);

let cache: { at: number; data: Record<string, string | null> } | null = null;

/** Fecha de arranque de incidencias por nombre de sucursal (cache de 5 minutos). */
export async function incidenciasDesdePorSucursal(): Promise<Record<string, string | null>> {
  if (cache && Date.now() - cache.at < 5 * 60_000) return cache.data;
  const { data } = await supabase.from('sucursales').select('nombre, incidencias_en_recibo_desde');
  const map = Object.fromEntries((data || []).map((s) => [s.nombre, s.incidencias_en_recibo_desde ?? null]));
  cache = { at: Date.now(), data: map };
  return map;
}
