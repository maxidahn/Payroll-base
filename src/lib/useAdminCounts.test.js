import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const source = new Bun.Transpiler({ loader: 'ts' }).transformSync(
  readFileSync(new URL('./useAdminCounts.ts', import.meta.url), 'utf8').replace(/^import .*;\n/gm, '').replace(/export /g, ''),
);

test('pending ticket counter refreshes every 30 seconds and on focus without stale cache', async () => {
  const calls = [];
  const db = { from(table) { calls.push(table); return { select(field, opts) { calls.push(opts); return { eq(key, value) { calls.push([key, value]); return Promise.resolve({ count: 1, error: null }); } }; } }; } };
  const hook = new Function('useQuery', 'supabase', `${source};return usePendingTicketsCount;`)((options) => options, db);
  const options = hook(true);
  expect(options.refetchInterval).toBe(30000);
  expect(options.refetchOnWindowFocus).toBe('always');
  expect(options.staleTime).toBe(0);
  expect(await options.queryFn()).toBe(1);
  expect(calls).toEqual(['purchase_tickets', { count: 'exact', head: true }, ['estado', 'por_aprobar']]);
  expect(hook(false).enabled).toBe(false);
});