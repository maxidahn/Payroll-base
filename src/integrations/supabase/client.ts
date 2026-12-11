import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';
import { brokeredPreviewStorage } from './previewAuthStorage';

// Datos de ESTA instalación. En una instalación desplegada el front y la API comparten dirección
// y la clave pública llega en /instalacion.js (la genera el servidor al arrancar); en desarrollo
// salen del archivo .env.
const instalacion = (globalThis as { __INSTALACION__?: { clavePublica?: string } }).__INSTALACION__;
export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL || globalThis.location?.origin || '';
const SUPABASE_PUBLISHABLE_KEY: string = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || instalacion?.clavePublica || '';

// Cuando la base o el servidor rechazan algo por el estado de la suscripción (solo consulta o sin
// acceso), se avisa a la pantalla para que lo explique con palabras. Ver src/lib/plataforma.ts.
const CODIGOS_PLATAFORMA = ['PLAT_SIN_ACCESO', 'PLAT_SOLO_LECTURA', '25006'];
const fetchConAvisos: typeof fetch = async (input, init) => {
  const respuesta = await fetch(input, init);
  if (respuesta.status !== 403 && respuesta.status !== 405) return respuesta;
  const cuerpo = await respuesta.clone().json().catch(() => null);
  const codigo = cuerpo?.code;
  if (!CODIGOS_PLATAFORMA.includes(codigo)) return respuesta;
  globalThis.dispatchEvent?.(new CustomEvent('plataforma:aviso', { detail: codigo }));
  if (codigo !== '25006') return respuesta;
  // La base contesta con un texto técnico en inglés; quien intentó guardar lee el motivo real.
  const cabeceras = new Headers(respuesta.headers);
  cabeceras.delete('content-length');
  cabeceras.delete('content-encoding');
  return new Response(JSON.stringify({ ...cuerpo, message: 'La cuenta está en modo de solo consulta: no se guardó el cambio.' }), {
    status: respuesta.status,
    statusText: respuesta.statusText,
    headers: cabeceras,
  });
};

// Import the supabase client like this:
// import { supabase } from "@/integrations/supabase/client";

export const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    storage: brokeredPreviewStorage(),
    persistSession: true,
    autoRefreshToken: true,
  },
  global: { fetch: fetchConAvisos },
});