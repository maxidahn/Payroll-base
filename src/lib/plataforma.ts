// Estado de la suscripción de ESTA instalación, tal como lo dictó Note Solutions.
// La base y el servidor son quienes lo hacen cumplir (ver drizzle/migrations/0067_puerta_plataforma.sql);
// aquí solo se decide qué se le explica a la persona en pantalla.
export type EstadoPlataforma = 'PRUEBA' | 'ACTIVA' | 'GRACIA' | 'SUSPENDIDA' | 'BLOQUEADA' | 'CANCELADA';

export interface EstadoInstalacion {
  estado: EstadoPlataforma;
  nota?: string | null;
  prueba_hasta?: string | null;
  pagado_hasta?: string | null;
  /** Lo dice la base junto con el estado: con la cuenta bloqueada no se pueden leer los roles. */
  es_admin?: boolean | null;
}

export type Aviso =
  | { tipo: 'ninguno' }
  | { tipo: 'franja'; tono: 'info' | 'alerta' | 'grave'; texto: string }
  | { tipo: 'cierre'; titulo: string; texto: string };

const ESTADOS: EstadoPlataforma[] = ['PRUEBA', 'ACTIVA', 'GRACIA', 'SUSPENDIDA', 'BLOQUEADA', 'CANCELADA'];

/** Evento que lanza el cliente de datos cuando la base o el servidor rechazan algo por el estado de la suscripción. */
export const EVENTO_PLATAFORMA = 'plataforma:aviso';

/** Cualquier respuesta que no se entienda cuenta como ACTIVA: un fallo de lectura no cierra la aplicación. */
export function leerEstado(dato: unknown): EstadoInstalacion {
  const d = (dato ?? {}) as Partial<EstadoInstalacion>;
  const estado = ESTADOS.includes(d.estado as EstadoPlataforma) ? (d.estado as EstadoPlataforma) : 'ACTIVA';
  return {
    estado,
    nota: d.nota ?? null,
    prueba_hasta: d.prueba_hasta ?? null,
    pagado_hasta: d.pagado_hasta ?? null,
    es_admin: typeof d.es_admin === 'boolean' ? d.es_admin : null,
  };
}

export const soloLectura = (e: EstadoInstalacion) => e.estado === 'SUSPENDIDA';
export const sinAcceso = (e: EstadoInstalacion) => e.estado === 'BLOQUEADA' || e.estado === 'CANCELADA';

function diasHasta(iso: string, hoy: Date): number {
  return Math.ceil((new Date(iso).getTime() - hoy.getTime()) / 86_400_000);
}

/**
 * Qué se muestra. Los temas de pago solo se le dicen al administrador; el resto del equipo
 * solo se entera cuando algo le cambia (no puede guardar o no puede entrar).
 */
export function avisoDe(e: EstadoInstalacion, quien: { esAdmin: boolean; hoy?: Date }): Aviso {
  const hoy = quien.hoy ?? new Date();
  const motivo = quien.esAdmin && e.nota ? ` Motivo: ${e.nota}` : '';
  switch (e.estado) {
    case 'PRUEBA': {
      if (!quien.esAdmin || !e.prueba_hasta) return { tipo: 'ninguno' };
      const dias = diasHasta(e.prueba_hasta, hoy);
      if (dias > 7) return { tipo: 'ninguno' };
      const cuando = dias <= 0 ? 'termina hoy' : dias === 1 ? 'termina mañana' : `termina en ${dias} días`;
      return { tipo: 'franja', tono: 'info', texto: `Tu periodo de prueba ${cuando}.` };
    }
    case 'GRACIA':
      if (!quien.esAdmin) return { tipo: 'ninguno' };
      return {
        tipo: 'franja',
        tono: 'alerta',
        texto: `Hay un pago pendiente de tu suscripción. Ponte al corriente para que la cuenta no quede en solo consulta.${motivo}`,
      };
    case 'SUSPENDIDA':
      return {
        tipo: 'franja',
        tono: 'grave',
        texto: quien.esAdmin
          ? `Cuenta suspendida: se puede consultar todo, pero no guardar cambios. Comunícate con Note Solutions para reactivarla.${motivo}`
          : 'El sistema está en modo de solo consulta: por ahora no se pueden guardar cambios. Avisa a tu administrador.',
      };
    case 'BLOQUEADA':
    case 'CANCELADA':
      return {
        tipo: 'cierre',
        titulo: e.estado === 'CANCELADA' ? 'Esta cuenta fue cancelada' : 'El servicio está bloqueado',
        texto: quien.esAdmin
          ? `No es posible entrar a la información de la empresa. Comunícate con Note Solutions para resolverlo.${motivo}`
          : 'El sistema no está disponible por el momento. Consulta con el administrador de tu empresa.',
      };
    default:
      return { tipo: 'ninguno' };
  }
}
