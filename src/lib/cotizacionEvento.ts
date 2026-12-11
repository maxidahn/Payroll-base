export const PEDIDO_POR_ENCARGO = 'Pedido por Encargo';

export const isPedidoPorEncargo = (tipoEvento?: string | null) => tipoEvento === PEDIDO_POR_ENCARGO;

export type EstadoCotizacion = 'borrador' | 'enviada' | 'aceptada' | 'rechazada' | 'cerrada';

/** Una cotización cerrada queda definitiva: no admite cambios de datos ni de productos. */
export const cotizacionCerrada = (estado?: string | null) => estado === 'cerrada';

/**
 * Sellos del documento. La marca de agua «Borrador» sale hasta que la cotización se envía,
 * se acepta o se cierra; la banda superior «pendiente de envío» nunca aplica a un pedido
 * por encargo, porque esos no se envían por correo.
 */
export const cotizacionSellos = (estado?: string | null, tipoEvento?: string | null) => {
  const marcaAgua = estado !== 'enviada' && estado !== 'aceptada' && estado !== 'cerrada';
  return { marcaAgua, banner: marcaAgua && !isPedidoPorEncargo(tipoEvento) };
};

export const validarContactoCotizacion = ({ tipoEvento, clienteId, clienteNombre, clienteTelefono }: {
  tipoEvento?: string | null;
  clienteId?: string | null;
  clienteNombre?: string | null;
  clienteTelefono?: string | null;
}): string | null => {
  if (isPedidoPorEncargo(tipoEvento)) {
    if (!clienteNombre?.trim()) return 'Escribe el nombre de la persona';
    if (!clienteTelefono?.trim()) return 'Escribe el celular de contacto';
    return null;
  }
  return clienteId ? null : 'Selecciona un cliente';
};

export interface Hora12Partes {
  hora: string;
  minuto: string;
  periodo: 'AM' | 'PM';
}

/** Convierte la hora guardada (HH:mm o HH:mm:ss) a controles de 12 horas. */
export const hora12Partes = (value?: string | null): Hora12Partes => {
  const match = /^(\d{2}):(\d{2})/.exec(value || '');
  if (!match) return { hora: '', minuto: '00', periodo: 'AM' };
  const hora24 = Number(match[1]);
  if (hora24 > 23 || Number(match[2]) > 59) return { hora: '', minuto: '00', periodo: 'AM' };
  return {
    hora: String(hora24 % 12 || 12).padStart(2, '0'),
    minuto: match[2],
    periodo: hora24 >= 12 ? 'PM' : 'AM',
  };
};

/** Guardamos una hora sin zona horaria; la pantalla y el PDF usan AM/PM. */
export const hora24DesdePartes = ({ hora, minuto, periodo }: Hora12Partes): string => {
  if (!hora) return '';
  const hora12 = Number(hora);
  const hora24 = (hora12 % 12) + (periodo === 'PM' ? 12 : 0);
  return `${String(hora24).padStart(2, '0')}:${minuto}`;
};

export const formatHora12 = (value?: string | null): string => {
  if (!value) return '—';
  const partes = hora12Partes(value);
  if (!partes.hora) return '—';
  return `${partes.hora}:${partes.minuto} ${partes.periodo === 'AM' ? 'a. m.' : 'p. m.'}`;
};

interface CotizacionConCliente {
  tipo_evento?: string | null;
  cliente_nombre?: string | null;
  cliente_telefono?: string | null;
  cotizacion_clientes?: {
    empresa?: string | null;
    contacto_nombre?: string | null;
  } | null;
}

/** El nombre del pedido vive en la cotización, no en el catálogo de clientes. */
export const cotizacionClienteNombre = (row: CotizacionConCliente): string => {
  if (isPedidoPorEncargo(row.tipo_evento)) {
    return row.cliente_nombre?.trim() || row.cotizacion_clientes?.contacto_nombre?.trim() || '—';
  }
  return row.cotizacion_clientes?.empresa?.trim() || '—';
};

export const cotizacionClienteDetalle = (row: CotizacionConCliente): string => {
  if (isPedidoPorEncargo(row.tipo_evento)) return row.cliente_telefono?.trim() || '';
  return row.cotizacion_clientes?.contacto_nombre?.trim() || '';
};

/** `conPersonas` = false en giros que cotizan pedidos y no eventos para N personas (src/lib/giro.ts). */
export const cotizacionTitulo = (tipoEvento?: string | null, numPax?: number, conPersonas = true): string => {
  if (!conPersonas) return `PRESUPUESTO — ${tipoEvento || 'Cotización'}`;
  const tipo = tipoEvento || 'Evento';
  return isPedidoPorEncargo(tipoEvento)
    ? `PRESUPUESTO — ${tipo}`
    : `PRESUPUESTO SERVICIO — ${tipo} ${numPax ?? 1} PAX`;
};
