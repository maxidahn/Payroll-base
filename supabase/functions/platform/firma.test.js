import { describe, expect, test } from 'bun:test';
import { createHash, createHmac } from 'node:crypto';
import { firmar, iguales, verificar } from './firma.ts';

// Así firma HQ (NoteSolutionsCore, src/lib/platform-client.ts). Si esto deja de coincidir, HQ no puede entrar.
const firmaDeHQ = (secreto, p) =>
  createHmac('sha256', secreto)
    .update(`${p.timestamp}\n${p.metodo.toUpperCase()}\n${p.ruta}\n${createHash('sha256').update(p.cuerpo).digest('hex')}`)
    .digest('hex');

const secreto = 'secreto-de-prueba';
const ahora = 1_800_000_000;
const base = { timestamp: String(ahora), metodo: 'PATCH', ruta: '/api/platform/instance', cuerpo: '{"status":"SUSPENDIDA"}' };

describe('firma de la puerta de plataforma', () => {
  test('coincide con la de HQ, con y sin cuerpo', async () => {
    expect(await firmar(secreto, base)).toBe(firmaDeHQ(secreto, base));
    const sinCuerpo = { ...base, metodo: 'get', ruta: '/api/platform/health', cuerpo: '' };
    expect(await firmar(secreto, sinCuerpo)).toBe(firmaDeHQ(secreto, sinCuerpo));
  });

  test('acepta una petición bien firmada', async () => {
    expect(await verificar(secreto, { ...base, firma: firmaDeHQ(secreto, base) }, ahora + 30)).toEqual({ ok: true });
  });

  test('rechaza sin firma, con otro secreto, con otro cuerpo, otra ruta u otro método', async () => {
    const firma = firmaDeHQ(secreto, base);
    expect((await verificar(secreto, { ...base, firma: null }, ahora)).error).toBe('unsigned');
    expect((await verificar(secreto, { ...base, timestamp: null, firma }, ahora)).error).toBe('unsigned');
    expect((await verificar('otro', { ...base, firma }, ahora)).error).toBe('bad_signature');
    expect((await verificar(secreto, { ...base, cuerpo: '{"status":"ACTIVA"}', firma }, ahora)).error).toBe('bad_signature');
    expect((await verificar(secreto, { ...base, ruta: '/api/platform/instance/export', firma }, ahora)).error).toBe('bad_signature');
    expect((await verificar(secreto, { ...base, metodo: 'DELETE', firma }, ahora)).error).toBe('bad_signature');
  });

  test('rechaza una petición vieja o con fecha rara (no se puede repetir una captura)', async () => {
    const firma = firmaDeHQ(secreto, base);
    expect((await verificar(secreto, { ...base, firma }, ahora + 301)).error).toBe('stale');
    expect((await verificar(secreto, { ...base, firma }, ahora - 301)).error).toBe('stale');
    expect((await verificar(secreto, { ...base, timestamp: 'ayer', firma }, ahora)).error).toBe('bad_timestamp');
  });

  test('la comparación exige igualdad exacta', () => {
    expect(iguales('abc', 'abc')).toBe(true);
    expect(iguales('abc', 'abd')).toBe(false);
    expect(iguales('abc', 'abcd')).toBe(false);
  });
});
