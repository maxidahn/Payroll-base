// Datos de marca de ESTA instalación para correos y enlaces. Nunca hay dominios ni remitentes escritos en el código:
// salen de la ficha «Empresa» (tabla empresa_config) o, si faltan, de las variables APP_URL y MAIL_FROM.
export interface EmpresaCorreo {
  nombre: string;
  /** "Nombre <correo>" listo para el campo from; null si no hay remitente configurado. */
  remitente: string | null;
  /** https://dominio sin barra final; cadena vacía si no hay dominio configurado. */
  urlApp: string;
  logoUrl: string;
  /** Logo para fondo oscuro; si falta, el claro. */
  logoOscuroUrl: string;
  color: string;
}

const limpiar = (s: string | null | undefined) => (s || '').trim();

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- cliente de supabase-js en Deno, sin tipos de la base
export async function leerEmpresa(client: any): Promise<EmpresaCorreo> {
  const { data } = await client.from('empresa_config')
    .select('nombre_comercial, remitente_nombre, remitente_email, dominio_app, logo_claro_path, logo_oscuro_path, color_principal')
    .eq('id', 1).maybeSingle();
  const nombre = limpiar(data?.nombre_comercial) || 'Nómina';
  const dominio = limpiar(data?.dominio_app).replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const urlApp = dominio ? `https://${dominio}` : limpiar(Deno.env.get('APP_URL')).replace(/\/+$/, '');
  const email = limpiar(data?.remitente_email);
  const remitente = email ? `${limpiar(data?.remitente_nombre) || nombre} <${email}>` : (limpiar(Deno.env.get('MAIL_FROM')) || null);
  let logoUrl = '';
  const publica = (path: string | null | undefined) => (path ? client.storage.from('empresa-logos').getPublicUrl(path).data?.publicUrl || '' : '');
  logoUrl = publica(data?.logo_claro_path);
  const logoOscuroUrl = publica(data?.logo_oscuro_path) || logoUrl;
  const color = /^#[0-9a-fA-F]{6}$/.test(limpiar(data?.color_principal)) ? limpiar(data?.color_principal) : '#1f6f5c';
  return { nombre, remitente, urlApp, logoUrl, logoOscuroUrl, color };
}

export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
