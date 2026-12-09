export function canManageProviders(access: { isAdmin: boolean }): boolean {
  return access.isAdmin === true;
}

export type ProviderContactDraft = {
  profesion: string;
  nombre: string;
  email: string;
  celular: string;
  nota: string;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Only profesión and nombre are required. Correo, celular and nota are optional. */
export function validateProviderContact(draft: ProviderContactDraft): string | null {
  if (!draft.profesion.trim() || !draft.nombre.trim()) return 'Profesión y nombre son obligatorios';
  if (draft.email.trim() && !EMAIL_RE.test(draft.email.trim())) return 'El correo no es válido';
  return null;
}

export function providerContactPayload(draft: ProviderContactDraft) {
  return {
    profesion: draft.profesion.trim(),
    nombre: draft.nombre.trim(),
    email: draft.email.trim() || null,
    celular: draft.celular.trim() || null,
    nota: draft.nota.trim() || null,
  };
}
