// Firma de las peticiones de plataforma. Es exactamente la que calcula HQ (NoteSolutionsCore,
// src/lib/platform-client.ts):
//   X-Platform-Timestamp: segundos Unix
//   X-Platform-Signature: hex(HMAC-SHA256(secreto, `${ts}\n${MÉTODO}\n${ruta}\n${sha256hex(cuerpo)}`))
// Sin dependencias: solo WebCrypto.
const texto = new TextEncoder();

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

export async function sha256Hex(dato: string): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', texto.encode(dato)));
}

export async function firmar(
  secreto: string,
  p: { timestamp: number | string; metodo: string; ruta: string; cuerpo: string },
): Promise<string> {
  const llave = await crypto.subtle.importKey('raw', texto.encode(secreto), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mensaje = `${p.timestamp}\n${p.metodo.toUpperCase()}\n${p.ruta}\n${await sha256Hex(p.cuerpo)}`;
  return hex(await crypto.subtle.sign('HMAC', llave, texto.encode(mensaje)));
}

/** Compara sin revelar por el tiempo de respuesta en qué carácter difieren. */
export function iguales(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let dif = 0;
  for (let i = 0; i < a.length; i++) dif |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return dif === 0;
}

export const VENTANA_SEG = 300;

export type Verificacion = { ok: true } | { ok: false; error: string; mensaje: string };

/** Valida fecha y firma de una petición. `ahora` en segundos Unix. */
export async function verificar(
  secreto: string,
  p: { timestamp: string | null; firma: string | null; metodo: string; ruta: string; cuerpo: string },
  ahora: number,
): Promise<Verificacion> {
  if (!p.timestamp || !p.firma) return { ok: false, error: 'unsigned', mensaje: 'Falta la firma de plataforma' };
  if (!/^\d{9,11}$/.test(p.timestamp)) return { ok: false, error: 'bad_timestamp', mensaje: 'Fecha de la petición inválida' };
  if (Math.abs(ahora - Number(p.timestamp)) > VENTANA_SEG)
    return { ok: false, error: 'stale', mensaje: 'La petición está fuera de la ventana de tiempo permitida' };
  const esperada = await firmar(secreto, { timestamp: p.timestamp, metodo: p.metodo, ruta: p.ruta, cuerpo: p.cuerpo });
  if (!iguales(esperada, p.firma.toLowerCase())) return { ok: false, error: 'bad_signature', mensaje: 'Firma inválida' };
  return { ok: true };
}
