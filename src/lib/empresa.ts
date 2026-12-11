import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { giroDe } from '@/lib/giro';

/** Ficha «Empresa» de esta instalación. Todos los lugares de marca leen de aquí. */
export interface Empresa {
  nombre_comercial: string;
  razon_social: string | null;
  rfc: string | null;
  domicilio: string | null;
  ciudad: string | null;
  telefono: string | null;
  correo_contacto: string | null;
  /** Clave del giro (src/lib/giro.ts); null mientras no se elige. */
  giro: string | null;
  /** Nombre del giro cuando se eligió «otro». */
  giro_otro: string | null;
  logo_claro_path: string | null;
  logo_oscuro_path: string | null;
  color_principal: string | null;
  sitio_web: string | null;
  remitente_nombre: string | null;
  remitente_email: string | null;
  dominio_app: string | null;
  primeros_pasos_completos: boolean;
}

export const EMPRESA_BUCKET = 'empresa-logos';
export const EMPRESA_QUERY_KEY = ['empresa'] as const;
/** Nombre que se muestra mientras la ficha está vacía. */
export const NOMBRE_GENERICO = 'Nómina';

const VACIA: Empresa = {
  nombre_comercial: '', razon_social: null, rfc: null, domicilio: null, ciudad: null, telefono: null, correo_contacto: null, giro: null, giro_otro: null, logo_claro_path: null, logo_oscuro_path: null,
  color_principal: null, sitio_web: null, remitente_nombre: null, remitente_email: null, dominio_app: null, primeros_pasos_completos: false,
};

let cache: Empresa = VACIA;

/** Lee la ficha. Con sesión lee la tabla completa; sin sesión, solo lo público (nombre, logos, color). */
export async function getEmpresa(): Promise<Empresa> {
  const { data: { session } } = await supabase.auth.getSession();
  if (session) {
    const { data, error } = await supabase.from('empresa_config').select('*').eq('id', 1).maybeSingle();
    if (!error && data) { cache = normalizar({ ...VACIA, ...(data as Partial<Empresa>) }); return cache; }
  }
  const { data } = await supabase.rpc('empresa_publica');
  const row = Array.isArray(data) ? data[0] : data;
  cache = normalizar({ ...VACIA, ...cache, ...(row || {}) });
  return cache;
}

/** El nombre siempre es texto, aunque una fila llegue con nulo. */
const normalizar = (e: Empresa): Empresa => ({ ...e, nombre_comercial: e.nombre_comercial ?? '' });

/** Último valor leído, para generadores de PDF y correos que no son componentes. */
export const empresaActual = (): Empresa => cache;
export const nombreEmpresa = (e: Empresa = cache) => e.nombre_comercial.trim() || NOMBRE_GENERICO;
/** Para declaraciones legales: la razón social si está cargada, si no el nombre comercial. */
export const razonSocialEmpresa = (e: Empresa = cache) => e.razon_social?.trim() || nombreEmpresa(e);

/** "Ciudad, a <fecha>" para documentos; sin ciudad cargada, solo la fecha. */
export const lugarYFecha = (fecha: string, e: Empresa = cache) => (e.ciudad?.trim() ? `${e.ciudad.trim()}, a ${fecha}` : fecha);

/** Dirección pública de la app: el dominio de la ficha o, si falta, el sitio donde corre. */
export const urlApp = (e: Empresa = cache) => {
  const d = e.dominio_app?.trim().replace(/^https?:\/\//, '').replace(/\/+$/, '');
  if (d) return `https://${d}`;
  return typeof window !== 'undefined' ? window.location.origin : '';
};
/** Sitio para pies de página: el sitio web de la ficha, o el dominio de la app. */
export const sitioPublico = (e: Empresa = cache) =>
  (e.sitio_web?.trim() || e.dominio_app?.trim() || '').replace(/^https?:\/\//, '').replace(/\/+$/, '');

export const logoPublicUrl = (path: string | null | undefined): string | null =>
  path ? supabase.storage.from(EMPRESA_BUCKET).getPublicUrl(path).data.publicUrl : null;

/** Logo para fondo claro (PDF, recibos, pantallas claras). Undefined si no hay logo cargado. */
export const logoClaroUrl = (e: Empresa = cache) => logoPublicUrl(e.logo_claro_path) ?? undefined;
/** Logo para fondo oscuro; si no hay, usa el claro. */
export const logoOscuroUrl = (e: Empresa = cache) => logoPublicUrl(e.logo_oscuro_path) ?? logoClaroUrl(e);

/** Convierte un color #rrggbb a "h s% l%" para las variables de Tailwind. */
export function hexToHslTriplet(hex: string): string | null {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (!m) return null;
  const [r, g, b] = m.slice(1).map((x) => parseInt(x, 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h /= 6;
  }
  return `${Math.round(h * 360)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
}

/** Aplica la marca en el documento: título, color principal y nombre de la app instalada. */
export function aplicarMarca(e: Empresa) {
  if (typeof document === 'undefined') return;
  const nombre = nombreEmpresa(e);
  document.title = e.nombre_comercial.trim() ? `${nombre} | Nómina` : NOMBRE_GENERICO;
  document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', nombre);
  const root = document.documentElement;
  const hsl = e.color_principal ? hexToHslTriplet(e.color_principal) : null;
  if (hsl) { root.style.setProperty('--primary', hsl); root.style.setProperty('--ring', hsl); }
  else { root.style.removeProperty('--primary'); root.style.removeProperty('--ring'); }
}

export function useEmpresa() {
  const query = useQuery({ queryKey: EMPRESA_QUERY_KEY, queryFn: getEmpresa, staleTime: 5 * 60_000 });
  const empresa = query.data ?? cache;
  useEffect(() => { if (query.data) aplicarMarca(query.data); }, [query.data]);
  return {
    empresa,
    nombre: nombreEmpresa(empresa),
    logoClaro: logoClaroUrl(empresa),
    logoOscuro: logoOscuroUrl(empresa),
    loading: query.isLoading,
    vacia: !query.isLoading && !empresa.nombre_comercial.trim(),
    refetch: query.refetch,
  };
}

/** Vocabulario del giro de la empresa, para componentes. */
export const useGiro = () => giroDe(useEmpresa().empresa);
/** Lo mismo para generadores de PDF y correos que no son componentes. */
export const giroActual = () => giroDe(cache);

export function useInvalidateEmpresa() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: EMPRESA_QUERY_KEY });
}
