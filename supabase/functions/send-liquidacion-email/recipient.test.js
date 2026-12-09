import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { registeredRecipient } from '../_shared/registeredRecipient.ts';

const source = new Bun.Transpiler({ loader: 'ts' }).transformSync(readFileSync(new URL('./index.ts', import.meta.url), 'utf8').replace(/^import .*;\n/gm, ''));
async function run({ email = 'employee@example.test', to, role = 'hr' } = {}) {
  let handler;
  const effects = [];
  const db = {
    from() { const q = { select() { return q; }, eq() { return q; }, async maybeSingle() { return { data: { id: 'settlement', tipo: 'renuncia', pdf_url: 'private.pdf', fecha_liquidacion: '2026-11-11', employees: { nombre: 'Test', apellido: 'Employee', email } } }; } }; return q; },
    storage: { from() { return { async download() { effects.push({ type: 'download' }); return { data: new Blob(['test pdf']) }; } }; } },
  };
  new Function('Deno', 'requireInternal', 'createClient', 'fetch', 'registeredRecipient', 'leerEmpresa', 'escEmpresa', source)(
    { env: { get: () => 'test-only' }, serve: fn => { handler = fn; } },
    async () => ['hr', 'admin'].includes(role) ? null : new Response('Denied', { status: 403 }), () => db,
    async (_, options) => { effects.push({ type: 'email', to: JSON.parse(options.body).to }); return new Response(JSON.stringify({ id: 'sent' })); }, registeredRecipient,
    async () => ({ nombre: 'Empresa de prueba', remitente: 'Empresa de prueba <no-reply@example.test>', urlApp: 'https://example.test', logoUrl: '', logoOscuroUrl: '', color: '#1f6f5c' }), (s) => s,
  );
  const response = await handler(new Request('https://example.test', { method: 'POST', body: JSON.stringify({ liquidacionId: 'settlement', to }) }));
  return { status: response.status, effects };
}
test('admin and HR settlement emails use only the registered employee mailbox', async () => {
  for (const role of ['hr', 'admin']) {
    expect(await run({ role })).toEqual({ status: 200, effects: [{ type: 'download' }, { type: 'email', to: ['employee@example.test'] }] });
    expect(await run({ role, to: 'outside@example.test' })).toEqual({ status: 400, effects: [] });
  }
});
test('missing or malformed employee email blocks sending before downloading the private PDF', async () => {
  for (const email of [null, '', 'a@example.test,b@example.test']) expect(await run({ email })).toEqual({ status: 400, effects: [] });
});
test('employee role remains forbidden from sending settlement emails', async () => {
  expect(await run({ role: 'employee' })).toEqual({ status: 403, effects: [] });
});