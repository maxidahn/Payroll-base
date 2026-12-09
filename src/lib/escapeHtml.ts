/**
 * Escapes a string for safe interpolation into HTML templates passed to
 * document.write() / innerHTML. Prevents stored XSS via fields editable by
 * end users (e.g. employee name, RFC, puesto, free-text descriptions).
 */
export const escapeHtml = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
};
