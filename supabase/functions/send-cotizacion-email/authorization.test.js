import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { registeredRecipient } from '../_shared/registeredRecipient.ts';

const source = new Bun.Transpiler({ loader: 'ts' }).transformSync(
  readFileSync(new URL('./index.ts', import.meta.url), 'utf8').replace(/^import .*;\n/gm, ''),
);

async function run({ role = 'employee', permitted = true, owner = 'caller', quoteId = 'quote', email = 'client@example.test', to } = {}) {
  let handler;
  const effects = [];
  const db = {
    auth: { getUser: async () => ({ data: { user: { id: 'caller' } }, error: null }) },
    from(table) {
      const filters = {};
      let mutation = false;
      const query = {
        select() { return query; },
        eq(key, value) { filters[key] = value; return query; },
        update() { mutation = true; return query; },
        async maybeSingle() {
          if (table === 'employees') return { data: permitted ? { id: 'employee' } : null };
          if (table === 'cotizaciones') return { data: filters.created_by && filters.created_by !== owner ? null : { id: 'quote', created_by: owner, cotizacion_clientes: { contacto_email: email } } };
        },
        then(resolve) {
          if (mutation) effects.push({ type: 'update', filters });
          return Promise.resolve({ data: table === 'user_roles' ? [{ role }] : null, error: null }).then(resolve);
        },
      };
      return query;
    },
  };
  new Function('Deno', 'requireInternal', 'createClient', 'fetch', 'registeredRecipient', 'leerEmpresa', 'escEmpresa', source)(
    { env: { get: () => 'test-only' }, serve: (fn) => { handler = fn; } },
    async () => null, () => db,
    async (_, options) => { effects.push({ type: 'email', to: JSON.parse(options.body).to }); return new Response(JSON.stringify({ id: 'sent' }), { status: 200 }); }, registeredRecipient,
    async () => ({ nombre: 'Empresa de prueba', remitente: 'Empresa de prueba <no-reply@example.test>', urlApp: 'https://example.test', logoUrl: '', logoOscuroUrl: '', color: '#1f6f5c' }), (s) => s,
  );
  const response = await handler(new Request('https://example.test', {
    method: 'POST', headers: { Authorization: 'Bearer test-only' },
    body: JSON.stringify({ cotizacionId: quoteId, to, pdfBase64: 'test', folio: 'test' }),
  }));
  return { status: response.status, effects };
}

describe('Quote email ownership authorization', () => {
  test('employee cannot email or change another employee quote', async () => {
    expect(await run({ owner: 'other' })).toEqual({ status: 403, effects: [] });
  });
  test('employee without quote permission has no effects', async () => {
    expect(await run({ permitted: false })).toEqual({ status: 403, effects: [] });
  });
  test('authorized employee sends own quote and update is owner-scoped', async () => {
    const result = await run();
    expect(result.status).toBe(200);
    expect(result.effects).toEqual([{ type: 'email', to: ['client@example.test'] }, { type: 'update', filters: { id: 'quote', created_by: 'caller' } }]);
  });
  test('admin and HR retain access to quotes they manage', async () => {
    for (const role of ['admin', 'hr']) expect((await run({ role, owner: 'other', permitted: false })).status).toBe(200);
  });
  test('quote identifier is mandatory before sending', async () => {
    expect(await run({ quoteId: null })).toEqual({ status: 400, effects: [] });
  });
  test('no profile may send quotes to an unregistered recipient', async () => {
    for (const role of ['employee', 'admin', 'hr']) expect(await run({ role, to: 'outside@example.test' })).toEqual({ status: 400, effects: [] });
  });
  test('missing or invalid client mailbox blocks send and status update', async () => {
    for (const email of [null, '', 'first@example.test,second@example.test']) expect(await run({ email })).toEqual({ status: 400, effects: [] });
  });
  test('without a requested recipient the server selects the client mailbox', async () => {
    const result = await run({ to: null });
    expect(result.status).toBe(400);
    const selected = await run({ to: undefined });
    expect(selected.effects[0]?.to).toEqual(['client@example.test']);
  });
});