import { PEDIDO_POR_ENCARGO } from '@/lib/cotizacionEvento';

/**
 * Giro de la empresa de ESTA instalación. Lo elige el administrador en Configuración → Ficha de la
 * empresa y de él salen los nombres y ejemplos que cambian de un negocio a otro (catálogo, cotizaciones,
 * reconocimientos, propinas). Ninguna pantalla debe asumir un giro: todas leen de aquí.
 */
export interface Giro {
  clave: string;
  nombre: string;
  /** Cómo se llama lo que vende: «Menú», «Catálogo», «Servicios». */
  catalogo: string;
  /** Cada renglón de una cotización: «Alimento», «Producto», «Servicio». */
  articulo: string;
  /** Renglones de ejemplo para la plantilla del catálogo: nombre, categoría, subcategoría, precio. */
  ejemplosCatalogo: [string, string, string, number][];
  cotizacion: {
    tipos: string[];
    /** true: se cotiza un evento para N personas; false: un pedido, sin número de personas. */
    conPersonas: boolean;
    etiquetaTipo: string;
    etiquetaFecha: string;
    tituloDatos: string;
    /** Completa «la cotización solicitada para …» en el correo al cliente. */
    motivo: string;
  };
  /** Categoría propia del giro en los reconocimientos entre compañeros. */
  reconocimiento: { label: string; emoji: string };
  /** El giro acostumbra propinas: muestra ese campo en la ficha del empleado. */
  propinas: boolean;
}

type Familia = 'alimentos' | 'comercio' | 'servicios';

const COTIZACION: Record<Familia, Giro['cotizacion']> = {
  alimentos: {
    tipos: ['Coffee Break', 'Desayuno', 'Comida', 'Merienda', PEDIDO_POR_ENCARGO, 'Otro'],
    conPersonas: true, etiquetaTipo: 'Tipo de evento', etiquetaFecha: 'Fecha del evento', tituloDatos: 'Datos del evento',
    motivo: 'el servicio de alimentos',
  },
  comercio: {
    tipos: ['Venta a empresa', 'Mayoreo', PEDIDO_POR_ENCARGO, 'Otro'],
    conPersonas: false, etiquetaTipo: 'Tipo de cotización', etiquetaFecha: 'Fecha de entrega', tituloDatos: 'Datos de la cotización',
    motivo: 'los productos solicitados',
  },
  servicios: {
    tipos: ['Servicio', 'Paquete de servicios', PEDIDO_POR_ENCARGO, 'Otro'],
    conPersonas: false, etiquetaTipo: 'Tipo de cotización', etiquetaFecha: 'Fecha del servicio', tituloDatos: 'Datos de la cotización',
    motivo: 'el servicio solicitado',
  },
};

const BASE: Record<Familia, Pick<Giro, 'catalogo' | 'articulo'>> = {
  alimentos: { catalogo: 'Menú', articulo: 'Alimento' },
  comercio: { catalogo: 'Catálogo', articulo: 'Producto' },
  servicios: { catalogo: 'Servicios', articulo: 'Servicio' },
};

interface Def {
  clave: string; nombre: string; familia: Familia;
  ejemplos: Giro['ejemplosCatalogo'];
  reconocimiento: Giro['reconocimiento'];
  propinas?: boolean;
  tipos?: string[];
}

const DEFS: Def[] = [
  { clave: 'abarrotes', nombre: 'Abarrotes / minisúper', familia: 'comercio',
    ejemplos: [['Arroz 1 kg', 'Abarrotes', 'Granos', 32], ['Refresco 600 ml', 'Bebidas', 'Refrescos', 20]],
    reconocimiento: { label: 'Excelencia en caja', emoji: '🛒' } },
  { clave: 'cafeteria', nombre: 'Cafetería', familia: 'alimentos', propinas: true,
    ejemplos: [['Café del día 12 oz', 'Cafetería', 'Clásicos', 42], ['Croissant sencillo', 'Pan y dulces', 'Hojaldres', 30]],
    reconocimiento: { label: 'Excelencia en barra', emoji: '☕' } },
  { clave: 'consultorio', nombre: 'Consultorio / clínica', familia: 'servicios',
    ejemplos: [['Consulta general', 'Consultas', 'Primera vez', 600], ['Limpieza dental', 'Tratamientos', 'Preventivos', 800]],
    reconocimiento: { label: 'Excelencia con pacientes', emoji: '🩺' } },
  { clave: 'estetica', nombre: 'Estética / barbería', familia: 'servicios', propinas: true,
    ejemplos: [['Corte de cabello', 'Cabello', 'Cortes', 180], ['Manicure', 'Uñas', 'Básicos', 220]],
    reconocimiento: { label: 'Excelencia en el servicio', emoji: '✂️' } },
  { clave: 'farmacia', nombre: 'Farmacia', familia: 'comercio',
    ejemplos: [['Paracetamol 500 mg 20 tabs', 'Medicamentos', 'Analgésicos', 35], ['Alcohol 70% 500 ml', 'Curación', 'Antisépticos', 48]],
    reconocimiento: { label: 'Excelencia en mostrador', emoji: '💊' } },
  { clave: 'ferreteria', nombre: 'Ferretería', familia: 'comercio',
    tipos: ['Venta a empresa', 'Mayoreo', 'Obra o proyecto', PEDIDO_POR_ENCARGO, 'Otro'],
    ejemplos: [['Martillo de uña 16 oz', 'Herramienta', 'Manual', 189], ['Tornillo 1/4" x 1" (100 pzas)', 'Tornillería', 'Tornillos', 95]],
    reconocimiento: { label: 'Excelencia en mostrador', emoji: '🔧' } },
  { clave: 'panaderia', nombre: 'Panadería / pastelería', familia: 'alimentos',
    tipos: [PEDIDO_POR_ENCARGO, 'Mesa de postres', 'Coffee Break', 'Otro'],
    ejemplos: [['Concha de vainilla', 'Pan dulce', 'Tradicional', 16], ['Pastel de chocolate 20 personas', 'Pasteles', 'Clásicos', 650]],
    reconocimiento: { label: 'Excelencia en el horno', emoji: '🥐' } },
  { clave: 'papeleria', nombre: 'Papelería', familia: 'comercio',
    ejemplos: [['Cuaderno profesional 100 hojas', 'Escolar', 'Cuadernos', 45], ['Caja de papel carta', 'Oficina', 'Papel', 980]],
    reconocimiento: { label: 'Excelencia en mostrador', emoji: '✏️' } },
  { clave: 'pintureria', nombre: 'Pinturería', familia: 'comercio',
    tipos: ['Venta a empresa', 'Mayoreo', 'Obra o proyecto', PEDIDO_POR_ENCARGO, 'Otro'],
    ejemplos: [['Pintura vinílica blanca 19 L', 'Vinílicas', 'Interiores', 1450], ['Rodillo de 9"', 'Accesorios', 'Rodillos', 85]],
    reconocimiento: { label: 'Excelencia en igualado de color', emoji: '🎨' } },
  { clave: 'restaurante', nombre: 'Restaurante / bar', familia: 'alimentos', propinas: true,
    tipos: ['Desayuno', 'Comida', 'Cena', 'Banquete', 'Coffee Break', PEDIDO_POR_ENCARGO, 'Otro'],
    ejemplos: [['Menú del día', 'Comidas', 'Menús', 120], ['Agua fresca 1 L', 'Bebidas', 'Sin alcohol', 55]],
    reconocimiento: { label: 'Excelencia en servicio a mesa', emoji: '🍽️' } },
  { clave: 'ropa', nombre: 'Tienda de ropa / boutique', familia: 'comercio',
    ejemplos: [['Playera básica', 'Dama', 'Playeras', 249], ['Pantalón de mezclilla', 'Caballero', 'Pantalones', 599]],
    reconocimiento: { label: 'Excelencia en piso de venta', emoji: '👕' } },
  { clave: 'servicios', nombre: 'Servicios profesionales', familia: 'servicios',
    ejemplos: [['Hora de consultoría', 'Consultoría', 'Por hora', 900], ['Iguala mensual', 'Igualas', 'Mensual', 8500]],
    reconocimiento: { label: 'Excelencia con clientes', emoji: '💼' } },
  { clave: 'taller', nombre: 'Taller mecánico', familia: 'servicios',
    ejemplos: [['Afinación mayor', 'Motor', 'Afinaciones', 1800], ['Cambio de balatas delanteras', 'Frenos', 'Balatas', 950]],
    reconocimiento: { label: 'Excelencia en taller', emoji: '🧰' } },
  { clave: 'zapateria', nombre: 'Zapatería', familia: 'comercio',
    ejemplos: [['Tenis deportivo', 'Caballero', 'Deportivo', 899], ['Zapato escolar', 'Infantil', 'Escolar', 549]],
    reconocimiento: { label: 'Excelencia en piso de venta', emoji: '👟' } },
];

const armar = (d: Def): Giro => ({
  clave: d.clave, nombre: d.nombre, ...BASE[d.familia],
  ejemplosCatalogo: d.ejemplos,
  cotizacion: { ...COTIZACION[d.familia], ...(d.tipos ? { tipos: d.tipos } : {}) },
  reconocimiento: d.reconocimiento,
  propinas: !!d.propinas,
});

export const GIRO_OTRO = 'otro';

/** Vocabulario neutro: giro «Otro» o ficha todavía sin giro. */
const NEUTRO: Giro = {
  clave: GIRO_OTRO, nombre: 'Otro', ...BASE.comercio,
  ejemplosCatalogo: [['Producto de ejemplo', 'Categoría', 'Subcategoría', 100], ['Servicio de ejemplo', 'Servicios', '', 250]],
  cotizacion: { ...COTIZACION.comercio, tipos: ['Venta', 'Servicio', PEDIDO_POR_ENCARGO, 'Otro'], motivo: 'lo solicitado' },
  reconocimiento: { label: 'Excelencia en el servicio', emoji: '⭐' },
  propinas: false,
};

/** Giros que se pueden elegir, en orden alfabético y con «Otro» al final. */
export const GIROS: Giro[] = [...DEFS.map(armar), NEUTRO];

/** Vocabulario del giro guardado en la ficha; neutro si falta o no se reconoce. */
export const giroDe = (e?: { giro?: string | null } | null): Giro =>
  GIROS.find((g) => g.clave === (e?.giro || '').trim()) ?? NEUTRO;

/** Nombre para mostrar: el del catálogo o, en «Otro», lo que escribió el administrador. */
export const nombreGiro = (e?: { giro?: string | null; giro_otro?: string | null } | null): string => {
  const g = giroDe(e);
  if (!e?.giro) return '';
  return g.clave === GIRO_OTRO ? (e.giro_otro?.trim() || g.nombre) : g.nombre;
};

/** Clave fija de la categoría de reconocimientos que cambia con el giro. */
export const CATEGORIA_DEL_GIRO = 'service';

interface Categoria { key: string; label: string; emoji: string }

/**
 * Al cambiar de giro, la categoría propia del giro toma el nombre nuevo solo si sigue con un
 * nombre de fábrica (el de cualquier giro); si el administrador la renombró, se respeta.
 */
export const categoriasParaGiro = <T extends Categoria>(categorias: T[], giro: Giro): T[] => {
  const deFabrica = new Set(GIROS.map((g) => g.reconocimiento.label));
  return categorias.map((c) => (c.key === CATEGORIA_DEL_GIRO && deFabrica.has(c.label) ? { ...c, ...giro.reconocimiento } : c));
};
