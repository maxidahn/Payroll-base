export function calendarBranches(ev: { sucursales?: string[] | null; sucursal?: string | null }): string[] {
  return ev.sucursales ?? (ev.sucursal ? [ev.sucursal] : []);
}

/** An empty selection represents all branches, not an event without an audience. */
export function calendarBranchPayload(allBranches: boolean, selected: string[]) {
  if (!allBranches && selected.length === 0) throw new Error('Selecciona al menos una sucursal');
  return { sucursales: allBranches ? null : [...new Set(selected)], sucursal: null };
}