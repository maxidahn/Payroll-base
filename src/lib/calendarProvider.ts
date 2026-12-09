/** A calendar event may be saved without an Agenda Proveedores contact. */
export function calendarProviderId(selection: string): string | null {
  return selection === 'ninguno' || !selection ? null : selection;
}