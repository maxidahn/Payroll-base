// Puerta de entrada de las funciones de servidor de una instalación.
// Recibe /<nombre-de-función> y la ejecuta en su propio proceso aislado.
// Igual que en la nube de Supabase: una función exige un token firmado por ESTA instalación,
// salvo que config.toml la marque con verify_jwt = false (esas validan al usuario por su cuenta).
// Sin dependencias externas: esta puerta tiene que arrancar aunque no haya salida a internet.
const FUNCIONES = '/home/deno/functions';
const JWT_SECRET = Deno.env.get('JWT_SECRET') ?? '';
const texto = new TextEncoder();
const llave = JWT_SECRET
  ? await crypto.subtle.importKey('raw', texto.encode(JWT_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'])
  : null;

function deBase64Url(v: string): Uint8Array {
  const b64 = v.replaceAll('-', '+').replaceAll('_', '/').padEnd(Math.ceil(v.length / 4) * 4, '=');
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

function funcionesSinJwt(): Set<string> {
  const sinJwt = new Set<string>();
  try {
    const toml = Deno.readTextFileSync(`${FUNCIONES}/config.toml`);
    const bloque = /\[functions\.([a-z0-9-]+)\]([^[]*)/g;
    for (const m of toml.matchAll(bloque)) {
      if (/verify_jwt\s*=\s*false/.test(m[2])) sinJwt.add(m[1]);
    }
  } catch (e) {
    console.error('No se pudo leer config.toml; todas las funciones exigirán token', e);
  }
  return sinJwt;
}
const SIN_JWT = funcionesSinJwt();

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (cuerpo: unknown, status: number) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

async function tokenValido(req: Request): Promise<boolean> {
  const [tipo, token] = (req.headers.get('authorization') ?? '').trim().split(/\s+/);
  if (!llave || tipo?.toLowerCase() !== 'bearer' || !token) return false;
  const partes = token.split('.');
  if (partes.length !== 3) return false;
  try {
    const cabecera = JSON.parse(new TextDecoder().decode(deBase64Url(partes[0])));
    if (cabecera.alg !== 'HS256') return false;
    const firmaOk = await crypto.subtle.verify('HMAC', llave, deBase64Url(partes[2]), texto.encode(`${partes[0]}.${partes[1]}`));
    if (!firmaOk) return false;
    const datos = JSON.parse(new TextDecoder().decode(deBase64Url(partes[1])));
    return typeof datos.exp !== 'number' || datos.exp > Date.now() / 1000;
  } catch {
    return false;
  }
}

Deno.serve(async (req: Request) => {
  const nombre = new URL(req.url).pathname.split('/')[1];

  if (nombre === '_salud') return json({ ok: true }, 200);
  if (!nombre || nombre === 'main' || !/^[a-z0-9-]+$/.test(nombre)) return json({ error: 'Función no encontrada' }, 404);

  const ruta = `${FUNCIONES}/${nombre}`;
  try {
    if (!(await Deno.stat(`${ruta}/index.ts`)).isFile) return json({ error: 'Función no encontrada' }, 404);
  } catch {
    return json({ error: 'Función no encontrada' }, 404);
  }

  if (req.method !== 'OPTIONS' && !SIN_JWT.has(nombre) && !(await tokenValido(req))) {
    return json({ error: 'No autorizado' }, 401);
  }

  try {
    const entorno = Deno.env.toObject();
    // @ts-ignore EdgeRuntime lo aporta el entorno de ejecución.
    const proceso = await EdgeRuntime.userWorkers.create({
      servicePath: ruta,
      memoryLimitMb: 256,
      workerTimeoutMs: 400_000,
      noModuleCache: false,
      envVars: Object.keys(entorno).map((k) => [k, entorno[k]]),
    });
    return await proceso.fetch(req);
  } catch (e) {
    console.error(`Fallo al ejecutar ${nombre}`, e);
    return json({ error: 'La función no pudo ejecutarse' }, 500);
  }
});
