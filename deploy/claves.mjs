#!/usr/bin/env node
// Genera las claves de UNA instalación nueva. Cada instalación tiene las suyas; nunca se reutilizan.
// Uso: node deploy/claves.mjs            → imprime VARIABLE=valor (para guardarlas como variables del proyecto)
import { createHmac, randomBytes } from 'node:crypto';

const b64 = (v) => Buffer.from(v).toString('base64url');
const aleatorio = (bytes) => randomBytes(bytes).toString('base64url');

function firmar(rol, secreto) {
  const ahora = Math.floor(Date.now() / 1000);
  const cabecera = b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  // Diez años: son las credenciales de servicio de la instalación, no sesiones de personas.
  const cuerpo = b64(JSON.stringify({ role: rol, iss: 'supabase', iat: ahora, exp: ahora + 10 * 365 * 24 * 3600 }));
  const firma = createHmac('sha256', secreto).update(`${cabecera}.${cuerpo}`).digest('base64url');
  return `${cabecera}.${cuerpo}.${firma}`;
}

const JWT_SECRET = aleatorio(48);
const claves = {
  POSTGRES_PASSWORD: aleatorio(32),
  JWT_SECRET,
  ANON_KEY: firmar('anon', JWT_SECRET),
  SERVICE_ROLE_KEY: firmar('service_role', JWT_SECRET),
  REALTIME_SECRET_KEY_BASE: aleatorio(64),
  REALTIME_DB_ENC_KEY: aleatorio(12), // exactamente 16 caracteres
  // Puerta de plataforma: en el alta automática la pone HQ; en una instalación hecha a mano se usa esta.
  PLATFORM_SECRET: aleatorio(48),
};

for (const [k, v] of Object.entries(claves)) console.log(`${k}=${v}`);
