import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';
import { brokeredPreviewStorage } from './previewAuthStorage';

// Datos de ESTA instalación. En una instalación desplegada el front y la API comparten dirección
// y la clave pública llega en /instalacion.js (la genera el servidor al arrancar); en desarrollo
// salen del archivo .env.
const instalacion = (globalThis as { __INSTALACION__?: { clavePublica?: string } }).__INSTALACION__;
export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL || globalThis.location?.origin || '';
const SUPABASE_PUBLISHABLE_KEY: string = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || instalacion?.clavePublica || '';

// Import the supabase client like this:
// import { supabase } from "@/integrations/supabase/client";

export const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    storage: brokeredPreviewStorage(),
    persistSession: true,
    autoRefreshToken: true,
  }
});