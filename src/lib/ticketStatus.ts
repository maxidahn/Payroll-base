export const TICKET_ESTADO_LABEL: Record<string, string> = {
  borrador: 'Gasto guardado · Sin enviar a aprobación',
  por_aprobar: 'Por aprobar',
  aprobado: 'Aprobado',
  rechazado: 'Rechazado · Corrige y reenvía',
  anulado: 'Anulado',
};
export const ticketEstadoLabel = (e?: string | null) => TICKET_ESTADO_LABEL[e || 'borrador'] || e || '';
/** Un ticket aprobado queda cerrado: no se edita ni se borra. */
export const ticketEditable = (e?: string | null) => e !== 'aprobado' && e !== 'anulado';
export const ticketDeletable = (e?: string | null) => e !== 'aprobado';

/** Non-admins retain the receipt detail, but cannot reopen completed reviews. */
export const ticketReviewAccessible = (estado: string | null | undefined, sentAt: string | null | undefined, isAdmin: boolean) =>
  isAdmin || (estado !== 'aprobado' && !sentAt);
