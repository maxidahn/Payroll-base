export const WEAK_PASSWORD_MESSAGE = 'Esta contraseña aparece en filtraciones conocidas y es fácil de adivinar. Elige otra contraseña distinta.';

export function isWeakPasswordError(err: unknown): boolean {
  const e = err as { message?: string; code?: string } | null;
  return /weak and easy to guess|weak_password|pwned/i.test(`${e?.message || ''} ${e?.code || ''}`);
}
