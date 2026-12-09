// Menús: «Inicio» siempre primero y el resto en orden alfabético (español).
export function sortMenu<T extends { label: string }>(items: T[]): T[] {
  return [...items].sort((a, b) =>
    a.label === 'Inicio' ? -1 : b.label === 'Inicio' ? 1 : a.label.localeCompare(b.label, 'es', { sensitivity: 'base' }));
}
