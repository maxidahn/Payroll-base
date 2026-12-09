export interface CertificadoLeido {
  serie?: string | null; folio?: string | null; nss?: string | null; nombre_asegurada?: string | null;
  ramo?: string | null; fecha_inicio?: string | null; dias_autorizados?: number | string | null; fecha_expedicion?: string | null;
}

/** Convierte dd/mm/aaaa o aaaa-mm-dd a aaaa-mm-dd; si no es válida devuelve ''. */
export function normalizarFecha(v?: string | null): string {
  const s = String(v ?? '').trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return s;
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return '';
}

const quitarAcentos = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Campos del formulario a partir del certificado leído. */
export function camposDesdeCertificado(c: CertificadoLeido) {
  const serie = String(c.serie ?? '').trim().toUpperCase();
  const folio = String(c.folio ?? '').replace(/\s+/g, '').trim();
  const dias = parseInt(String(c.dias_autorizados ?? ''), 10);
  return {
    folio: [serie, folio].filter(Boolean).join(' '),
    fecha_inicio: normalizarFecha(c.fecha_inicio) || normalizarFecha(c.fecha_expedicion),
    dias: Number.isFinite(dias) && dias > 0 ? String(dias) : '',
    esMaternidad: c.ramo ? quitarAcentos(c.ramo).includes('maternidad') : null,
  };
}

/** Busca la empleada por NSS y luego por coincidencia de palabras del nombre. */
export function buscarEmpleada<T extends { id: string; nombre: string; apellido?: string | null; nss?: string | null }>(lista: T[], c: CertificadoLeido): T | null {
  const nss = String(c.nss ?? '').replace(/\D/g, '');
  if (nss) { const e = lista.find(x => String(x.nss ?? '').replace(/\D/g, '') === nss); if (e) return e; }
  const palabras = quitarAcentos(String(c.nombre_asegurada ?? '')).split(/\s+/).filter(w => w.length > 2);
  if (!palabras.length) return null;
  let mejor: T | null = null; let max = 0;
  for (const e of lista) {
    const nom = quitarAcentos(`${e.nombre} ${e.apellido ?? ''}`).split(/\s+/);
    const hits = palabras.filter(w => nom.includes(w)).length;
    if (hits > max) { max = hits; mejor = e; }
  }
  return max >= 2 ? mejor : null;
}
