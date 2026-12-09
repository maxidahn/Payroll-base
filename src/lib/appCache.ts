import { supabase } from '@/integrations/supabase/client';

/**
 * Caché en memoria (por sesión de pestaña) para datos de referencia
 * que casi no cambian y hoy se consultan en cada pantalla.
 */
type Loader<T> = () => Promise<T>;

interface Entry<T> {
  value: T | null;
  expiresAt: number;
  inflight: Promise<T> | null;
}

const store = new Map<string, Entry<unknown>>();

async function cached<T>(key: string, ttlMs: number, loader: Loader<T>): Promise<T> {
  const now = Date.now();
  const entry = store.get(key) as Entry<T> | undefined;
  if (entry) {
    if (entry.inflight) return entry.inflight;
    if (entry.value !== null && entry.expiresAt > now) return entry.value;
  }
  const inflight = loader()
    .then((value) => {
      store.set(key, { value, expiresAt: Date.now() + ttlMs, inflight: null });
      return value;
    })
    .catch((err) => {
      store.delete(key);
      throw err;
    });
  store.set(key, { value: entry?.value ?? null, expiresAt: 0, inflight });
  return inflight;
}

export function invalidateCache(prefix?: string) {
  if (!prefix) {
    store.clear();
    return;
  }
  for (const key of Array.from(store.keys())) {
    if (key.startsWith(prefix)) store.delete(key);
  }
}

const TTL = 5 * 60 * 1000;

export interface SucursalRef {
  id: string;
  nombre: string;
  iniciales: string | null;
  activo: boolean | null;
}

/** Todas las sucursales (activas e inactivas). */
export function getSucursales(): Promise<SucursalRef[]> {
  return cached('sucursales', TTL, async () => {
    const { data } = await supabase
      .from('sucursales')
      .select('id, nombre, iniciales, activo')
      .order('nombre');
    return (data || []) as SucursalRef[];
  });
}

/** Solo sucursales activas. */
export async function getSucursalesActivas(): Promise<SucursalRef[]> {
  const all = await getSucursales();
  return all.filter((s) => s.activo !== false);
}

export function invalidateSucursales() {
  invalidateCache('sucursales');
}

/** Configuraciones globales por clave, en un solo viaje al servidor. */
export function getConfiguraciones(claves: string[]): Promise<Record<string, string>> {
  const key = `config:${[...claves].sort().join(',')}`;
  return cached(key, TTL, async () => {
    const { data } = await supabase
      .from('configuraciones')
      .select('clave, valor')
      .in('clave', claves);
    const map: Record<string, string> = {};
    (data || []).forEach((c: { clave: string; valor: string }) => {
      map[c.clave] = c.valor;
    });
    return map;
  });
}

export function invalidateConfiguraciones() {
  invalidateCache('config:');
}

/** Campos del perfil del empleado autenticado, compartidos entre pantallas del portal. */
const EMPLOYEE_LIGHT_FIELDS = [
  'id', 'nombre', 'apellido', 'puesto', 'sucursal', 'avatar_url', 'fecha_ingreso', 'fecha_nacimiento',
  'salario_mensual', 'bono_puntualidad', 'bono_productividad', 'propinas_promedio', 'bono_ventas',
  'bono_ventas_porcentaje', 'horario', 'hora_entrada', 'hora_salida', 'horarios_por_dia',
  'asistencia_requerida', 'es_lider_sucursal', 'puede_pedir_insumos', 'puede_generar_cotizaciones',
  'puede_cargar_compras', 'email', 'telefono', 'direccion', 'estado_salud', 'tipo_identificacion',
  'numero_identificacion', 'curp', 'rfc', 'nss', 'cuenta_bancaria', 'banco', 'tarjeta', 'banco_tarjeta',
  'contacto_emergencia_1_nombre', 'contacto_emergencia_1_telefono', 'contacto_emergencia_1_parentesco',
  'contacto_emergencia_2_nombre', 'contacto_emergencia_2_telefono', 'contacto_emergencia_2_parentesco',
  'archivo_identificacion_url', 'comprobante_domicilio_url', 'contrato_firmado_url',
  'tipo_contratacion', 'fecha_fin_contrato', 'activo',
].join(',');

/** Perfil ligero del empleado logueado (5 min de caché; dedupe entre pantallas). */
export function getMiEmpleado(employeeId: string): Promise<Record<string, any> | null> {
  return cached(`emp:${employeeId}`, TTL, async () => {
    const { data } = await supabase
      .from('employees')
      .select(EMPLOYEE_LIGHT_FIELDS)
      .eq('id', employeeId)
      .maybeSingle();
    return (data as Record<string, any>) ?? null;
  });
}

/** Invalida el perfil en caché (tras guardar o subir documentos). */
export function invalidateMiEmpleado(employeeId?: string) {
  if (employeeId) invalidateCache(`emp:${employeeId}`);
  else invalidateCache('emp:');
}
