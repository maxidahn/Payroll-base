export interface InsumoRepetible {
  id: string;
  nombre: string;
  activo: boolean;
  repetido_de?: string | null;
  costeo_articulo_id?: number | null;
}

export interface Repetido<T extends InsumoRepetible> {
  grupo: string;
  conserva: T;
  sobra: boolean;
}

export function normalizarInsumo(nombre: string): string {
  return nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9\s]/g, '').trim().split(/\s+/)
    .map(palabra => palabra.length > 3 && palabra.endsWith('es') ? palabra.slice(0, -2)
      : palabra.length > 2 && palabra.endsWith('s') ? palabra.slice(0, -1) : palabra)
    .join(' ');
}

const alfabetico = (a: string, b: string) => a.localeCompare(b, 'es', { sensitivity: 'base' });

export function detectarRepetidos<T extends InsumoRepetible>(insumos: readonly T[]): Map<string, Repetido<T>> {
  const porId = new Map(insumos.map(it => [it.id, it]));
  const padres = new Map(insumos.map(it => [it.id, it.id]));
  const raiz = (id: string): string => {
    const padre = padres.get(id);
    if (!padre || padre === id) return id;
    const resultado = raiz(padre);
    padres.set(id, resultado);
    return resultado;
  };
  const unir = (a: string, b: string) => padres.set(raiz(a), raiz(b));
  const nombres = new Map<string, string>();
  for (const it of insumos) {
    if (it.repetido_de && porId.has(it.repetido_de)) unir(it.id, it.repetido_de);
    if (!it.activo) continue;
    const nombre = normalizarInsumo(it.nombre);
    if (!nombre) continue;
    const anterior = nombres.get(nombre);
    if (anterior) unir(it.id, anterior);
    else nombres.set(nombre, it.id);
  }
  const grupos = new Map<string, T[]>();
  for (const it of insumos) {
    const clave = raiz(it.id);
    const miembros = grupos.get(clave) ?? [];
    miembros.push(it);
    grupos.set(clave, miembros);
  }
  const resultado = new Map<string, Repetido<T>>();
  for (const miembros of grupos.values()) {
    if (miembros.length < 2 && !miembros[0]?.repetido_de) continue;
    const destinos = new Set(miembros.map(it => it.repetido_de).filter(Boolean));
    const prioridad = (it: T) => destinos.has(it.id) ? 0 : it.costeo_articulo_id != null ? 1 : 2;
    const conserva = [...miembros].sort((a, b) => prioridad(a) - prioridad(b)
      || Number(Boolean(a.repetido_de)) - Number(Boolean(b.repetido_de))
      || a.nombre.length - b.nombre.length || alfabetico(a.nombre, b.nombre) || a.id.localeCompare(b.id))[0];
    if (!conserva) continue;
    const grupo = miembros.map(it => it.id).sort().join(':');
    for (const it of miembros) resultado.set(it.id, { grupo, conserva, sobra: it.id !== conserva.id });
  }
  return resultado;
}

// Non-duplicates keep their original order. Sorting never mutates the catalog.
export function ordenarRepetidos<T extends InsumoRepetible>(insumos: readonly T[], repetidos: Map<string, Repetido<T>>): T[] {
  return [...insumos].sort((a, b) => {
    const ra = repetidos.get(a.id), rb = repetidos.get(b.id);
    if (!ra || !rb) return Number(Boolean(rb)) - Number(Boolean(ra));
    if (ra.grupo !== rb.grupo) return alfabetico(ra.conserva.nombre, rb.conserva.nombre) || ra.grupo.localeCompare(rb.grupo);
    return Number(ra.sobra) - Number(rb.sobra) || alfabetico(a.nombre, b.nombre) || a.id.localeCompare(b.id);
  });
}

export function accionEliminarInsumo(pedidos: number): 'desactivar' | 'eliminar' {
  return pedidos > 0 ? 'desactivar' : 'eliminar';
}