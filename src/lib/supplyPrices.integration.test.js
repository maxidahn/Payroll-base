import { expect, test } from 'bun:test';
import postgres from 'postgres';

const integration = process.env.SUPABASE_DB_URL ? test : test.skip;

integration('solicitantes y RRHH no consultan precios de presentaciones; admin sí', async () => {
  const db = postgres(process.env.SUPABASE_DB_URL, { max: 1, prepare: false });
  try {
    expect((await db`SELECT has_column_privilege('authenticated','public.supply_item_presentations','precio','SELECT') allowed`)[0].allowed).toBe(false);
    expect((await db`SELECT has_column_privilege('authenticated','public.supply_item_presentations','nombre','SELECT') allowed`)[0].allowed).toBe(true);
    expect((await db`SELECT has_function_privilege('authenticated','public.get_supply_presentation_prices()','EXECUTE') allowed`)[0].allowed).toBe(true);
    expect((await db`SELECT has_function_privilege('anon','public.get_supply_presentation_prices()','EXECUTE') allowed`)[0].allowed).toBe(false);
    const definitions = await db`SELECT pg_get_functiondef('public.get_supply_presentation_prices()'::regprocedure) body`;
    expect(definitions[0].body).toContain("IF NOT public.has_role(auth.uid(), 'admin')");
    expect(definitions[0].body).toContain("ERRCODE = '42501'");
  } finally { await db.end(); }
});