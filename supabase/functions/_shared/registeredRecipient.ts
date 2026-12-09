/** Resolve one database-bound mailbox; never allow caller-selected destinations. */
export function registeredRecipient(value: unknown, requested: unknown): string {
  if (typeof value !== 'string' || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(value.trim())) {
    throw new Error('El destinatario no tiene un correo registrado válido. Actualiza su ficha antes de enviar.');
  }
  const email = value.trim();
  if (requested !== undefined && (typeof requested !== 'string' || requested.trim().toLowerCase() !== email.toLowerCase())) {
    throw new Error('Solo se permite enviar al correo registrado del destinatario.');
  }
  return email;
}