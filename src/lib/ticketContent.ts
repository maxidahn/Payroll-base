export type ContentUnit = 'g' | 'kg' | 'ml' | 'L' | 'pza';
export type BaseUnit = 'kg' | 'L' | 'pza';

export function contentBaseUnit(unit?: string | null): BaseUnit {
  const value = unit?.trim().toLowerCase();
  if (value === 'l' || value === 'ml') return 'L';
  if (value === 'pza') return 'pza';
  return 'kg';
}

export function compatibleContentUnits(base: BaseUnit): ContentUnit[] {
  return base === 'kg' ? ['g', 'kg'] : base === 'L' ? ['ml', 'L'] : ['pza'];
}

/** Keep persisted ticket content in base units; never infer a conversion from magnitude. */
export function contentToBase(value: number | null, unit: ContentUnit, base: BaseUnit): number | null {
  if (!compatibleContentUnits(base).includes(unit)) throw new Error(`Unidad incompatible: usa ${compatibleContentUnits(base).join(' o ')}.`);
  if (value == null) return null;
  if (!Number.isFinite(value) || value < 0) throw new Error('El contenido debe ser un número válido mayor o igual a cero.');
  return unit === 'g' || unit === 'ml' ? value / 1000 : value;
}

export function contentFromBase(value: number | null, unit: ContentUnit): number | null {
  if (value == null) return null;
  return unit === 'g' || unit === 'ml' ? Number((value * 1000).toPrecision(15)) : value;
}

export function ticketUnitCost(amount: number, quantity: number, content: number | null): number | null {
  return quantity > 0 && content != null && content > 0 && Number.isFinite(content)
    ? amount / (quantity * content) : null;
}