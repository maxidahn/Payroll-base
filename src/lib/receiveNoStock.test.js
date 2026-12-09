import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

describe('Recibido', () => {
  test('marcar Recibido no llama a ninguna función de stock', () => {
    const src = readFileSync(new URL('../pages/portal/PortalSupplyOrders.tsx', import.meta.url), 'utf8');
    expect(src.includes('functions.invoke')).toBe(false);
    expect(src.includes("rpc('mark_supply_received'")).toBe(true);
  });
});
