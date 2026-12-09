import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const source = new Bun.Transpiler({ loader: 'ts' }).transformSync(readFileSync(new URL('./usePortalReceipts.ts', import.meta.url), 'utf8').replace(/^import .*;\n/gm, '').replace(/export /g, ''));
function setup(data, error = null) {
  const db = { from() { const q = { select() { return q; }, eq() { return q; }, async maybeSingle() { return { data, error }; } }; return q; } };
  return new Function('useQuery', 'supabase', `${source};return usePortalReceipts;`)(options => options, db)();
}
test('disabled receipts never authorize employee section access', async () => {
  expect(await setup({ valor: 'false' }).queryFn()).toBe(false);
});
test('enabled receipts authorize the employee section', async () => {
  expect(await setup({ valor: 'true' }).queryFn()).toBe(true);
});
test('missing or unreadable setting cannot grant access', async () => {
  expect(await setup(null).queryFn()).toBe(false);
  expect(await setup({ valor: 'unexpected' }).queryFn()).toBe(false);
  await expect(setup(null, new Error('Unavailable')).queryFn()).rejects.toThrow('Unavailable');
});
test('setting is refreshed on every mount, focus and every 15 seconds without stale cache', () => {
  const opts = setup(null);
  expect(opts.staleTime).toBe(0);
  expect(opts.refetchOnMount).toBe('always');
  expect(opts.refetchOnWindowFocus).toBe('always');
  expect(opts.refetchInterval).toBe(15000);
});