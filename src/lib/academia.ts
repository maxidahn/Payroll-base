export type ManualPermission =
  | 'es_lider_sucursal'
  | 'puede_pedir_insumos'
  | 'puede_comprar_insumos'
  | 'puede_cargar_compras'
  | 'puede_generar_cotizaciones'
  | 'puede_ver_proveedores';

/** 'staff' = administradores y RRHH; 'admin' = solo administradores. */
export type ManualAudience = 'all' | 'staff' | 'admin' | ManualPermission;
export type ManualTopic = 'Personal' | 'Operación' | 'Ventas' | 'Comunicación';

export interface ManualStep {
  titulo: string;
  texto: string;
  /** Nombre de la captura en src/assets/academia (sin extensión). */
  captura?: string;
  tip?: string;
  importante?: string;
}

export interface Manual {
  id: string;
  titulo: string;
  tema: ManualTopic;
  resumen: string;
  audience: ManualAudience;
  pasos: ManualStep[];
}

export type EmployeePermissions = Partial<Record<ManualPermission, boolean | null>>;

/** Admin ve todo; RRHH ve todo menos guías solo-admin; el empleado ve lo general y lo marcado en su ficha. */
export function visibleManuals(list: Manual[], perms: EmployeePermissions | null, staff: boolean, isAdmin: boolean = staff): Manual[] {
  if (isAdmin) return list;
  if (staff) return list.filter((m) => m.audience !== 'admin');
  return list.filter((m) => m.audience === 'all' || (m.audience !== 'staff' && m.audience !== 'admin' && perms?.[m.audience] === true));
}

export const AUDIENCE_LABEL: Record<ManualAudience, string> = {
  all: 'Todos',
  staff: 'Administración y RRHH',
  admin: 'Administradores',
  es_lider_sucursal: 'Líder de sucursal',
  puede_pedir_insumos: 'Pedir insumos',
  puede_comprar_insumos: 'Comprador',
  puede_cargar_compras: 'Cargar compras',
  puede_generar_cotizaciones: 'Cotizaciones',
  puede_ver_proveedores: 'Agenda Proveedores',
};

export const MANUALS: Manual[] = [
  {
    id: 'primeros-pasos',
    titulo: 'Primeros pasos',
    tema: 'Personal',
    audience: 'all',
    resumen: 'Entra al portal, recuerda tu correo, instala la app en tu celular y cierra sesión.',
    pasos: [
      { titulo: 'Entra con tu correo', texto: 'Escribe el correo y la contraseña que te llegaron en el correo de bienvenida y toca "Iniciar sesión".' },
      { titulo: 'Marca "Recordarme"', texto: 'La próxima vez tu correo ya estará escrito. Tu celular puede guardar la contraseña por ti.', tip: 'La app nunca guarda tu contraseña; lo hace el llavero de tu celular.' },
      { titulo: 'Instala la app', texto: 'En "Mi Perfil" toca "Agregar a pantalla de inicio". En Android acepta el aviso; en iPhone abre en Safari, toca Compartir y luego "Agregar a inicio".' },
      { titulo: 'Cierra sesión', texto: 'Abre el menú y toca "Cerrar sesión" si usas un celular compartido.' },
    ],
  },
  {
    id: 'asistencia',
    titulo: 'Registrar asistencia',
    tema: 'Personal',
    audience: 'all',
    resumen: 'Marca tu entrada y salida con el QR de la sucursal y tu ubicación.',
    pasos: [
      { titulo: 'Abre Asistencia', texto: 'En el menú toca "Asistencia".' },
      { titulo: 'Permite la ubicación', texto: 'El celular te pedirá permiso de ubicación. Acéptalo: solo se usa para confirmar que estás en la sucursal.', importante: 'Si estás lejos de la sucursal, el registro no se acepta.' },
      { titulo: 'Escanea el QR', texto: 'Apunta la cámara al QR de tu sucursal. Verás confirmación de entrada o salida.' },
      { titulo: 'Revisa tus etiquetas', texto: '"Retardo" en rojo afecta el bono de puntualidad. "Temprano" en azul solo es informativo. Un día sin registro cuenta como falta.' },
    ],
  },
  {
    id: 'solicitudes',
    titulo: 'Solicitudes',
    tema: 'Personal',
    audience: 'all',
    resumen: 'Pide vacaciones, adelantos, faltas o permisos y sigue su estado.',
    pasos: [
      { titulo: 'Abre Mis Solicitudes', texto: 'En el menú toca "Mis Solicitudes".' },
      { titulo: 'Elige el tipo', texto: 'Vacaciones, adelanto, falta o permiso. Llena las fechas o el monto y el motivo.' },
      { titulo: 'Envía', texto: 'Tu solicitud queda "Pendiente" y administración recibe un aviso.' },
      { titulo: 'Sigue el estado', texto: 'Verás "Aprobada" o "Rechazada" con el comentario. También te llega un correo.', tip: 'Las vacaciones se cuentan en días hábiles.' },
    ],
  },
  {
    id: 'kudos',
    titulo: 'Kudos',
    tema: 'Comunicación',
    audience: 'all',
    resumen: 'Reconoce a un compañero por su buen trabajo.',
    pasos: [
      { titulo: 'Busca Kudos en Inicio', texto: 'En tu Inicio encontrarás la tarjeta de reconocimientos.' },
      { titulo: 'Elige compañero y categoría', texto: 'Selecciona a la persona, una categoría y escribe un mensaje corto.' },
      { titulo: 'Envía', texto: 'Tu compañero lo verá en su portal. Puedes avisar también a su gerente.' },
    ],
  },
  {
    id: 'documentos-perfil',
    titulo: 'Mis documentos y mi perfil',
    tema: 'Personal',
    audience: 'all',
    resumen: 'Mantén tus datos al día, sube tu identificación y consulta tu contrato.',
    pasos: [
      { titulo: 'Abre Mi Perfil', texto: 'Revisa teléfono, dirección y contactos de emergencia. Guarda los cambios.' },
      { titulo: 'Sube tus documentos', texto: 'Toca subir identificación y comprobante de domicilio. Una foto clara es suficiente.' },
      { titulo: 'Consulta Documentos', texto: 'En "Documentos" está tu contrato firmado, los manuales de convivencia y las reglas de sucursal.' },
    ],
  },
  {
    id: 'lider',
    titulo: 'Líder de sucursal',
    tema: 'Operación',
    audience: 'es_lider_sucursal',
    resumen: 'Tu equipo del día, el checklist y las alertas del calendario.',
    pasos: [
      { titulo: 'Mi Sucursal', texto: 'Ve quién llegó, quién falta y los próximos cumpleaños de tu equipo.' },
      { titulo: 'Checklist del Líder', texto: 'Marca cada tarea cuando la completes. Las tareas se reinician según su frecuencia.' },
      { titulo: 'Calendario y alertas', texto: 'Consulta los eventos de tu sucursal. El día de un evento con alerta verás un aviso al entrar.' },
    ],
  },
  {
    id: 'pedir-insumos',
    titulo: 'Pedir insumos',
    tema: 'Operación',
    audience: 'puede_pedir_insumos',
    resumen: 'Arma el pedido de tu sucursal y confirma cuando llegue.',
    pasos: [
      { titulo: 'Abre Pedir Insumos', texto: 'En el menú toca "Pedir Insumos".' },
      { titulo: 'Agrega cantidades', texto: 'Busca cada insumo, escribe la cantidad y la unidad.' },
      { titulo: 'Envía el pedido', texto: 'El pedido pasa al comprador.' },
      { titulo: 'Marca "Recibido"', texto: 'Cuando llegue la mercancía, marca cada línea como Recibido.', importante: 'Solo al marcar Recibido se suma el stock al inventario. Hazlo una vez que lo tengas físicamente.' },
    ],
  },
  {
    id: 'comprar-insumos',
    titulo: 'Comprar insumos',
    tema: 'Operación',
    audience: 'puede_comprar_insumos',
    resumen: 'Lista consolidada de pedidos por proveedor para salir a comprar.',
    pasos: [
      { titulo: 'Abre Comprar Insumos', texto: 'Verás todos los pedidos agrupados por proveedor.' },
      { titulo: 'Anota la cantidad', texto: 'Indica cuánto compraste. El detalle de marca y contenido se captura en el ticket de compra.' },
      { titulo: 'Marca comprado', texto: 'Marca cada línea como comprada. Puedes dejar una nota si algo faltó.' },
    ],
  },
  {
    id: 'compras',
    titulo: 'Cargar compras',
    tema: 'Operación',
    audience: 'puede_cargar_compras',
    resumen: 'Registra tickets con una foto y la app lee los datos.',
    pasos: [
      { titulo: 'Abre Compras', texto: 'Toca "Nuevo ticket".' },
      { titulo: 'Toma la foto', texto: 'La app lee proveedor, fecha, productos y total. Revisa y corrige si algo salió mal.', tip: 'Foto con buena luz y el ticket completo.' },
      { titulo: 'Gasto general', texto: 'Si el gasto es para varias sucursales, marca "Gasto general" y reparte porcentajes.' },
      { titulo: 'Guarda', texto: 'El ticket queda registrado para administración.' },
    ],
  },
  {
    id: 'cotizaciones',
    titulo: 'Cotizaciones',
    tema: 'Ventas',
    audience: 'puede_generar_cotizaciones',
    resumen: 'Crea cotizaciones para eventos, por día, y envíalas en PDF.',
    pasos: [
      { titulo: 'Nueva cotización', texto: 'En "Cotizaciones" toca "Nueva". Elige cliente, sucursal, fecha y personas.' },
      { titulo: 'Agrega productos por día', texto: 'Para eventos de varios días, agrega los productos en cada día. Puedes editar el precio.' },
      { titulo: 'Descuento y totales', texto: 'Aplica descuento si corresponde; si es cero no aparece en el PDF.' },
      { titulo: 'PDF y envío', texto: 'Genera el PDF o envíalo por correo al cliente desde la misma pantalla.' },
    ],
  },
  {
    id: 'proveedores',
    titulo: 'Agenda Proveedores',
    tema: 'Operación',
    audience: 'puede_ver_proveedores',
    resumen: 'Encuentra técnicos y proveedores por profesión.',
    pasos: [
      { titulo: 'Abre Agenda Proveedores', texto: 'Los contactos están ordenados por profesión.' },
      { titulo: 'Busca y llama', texto: 'Usa el buscador y toca el celular o correo para contactar.' },
      { titulo: 'Agrega un contacto', texto: 'Toca "Nuevo", llena profesión, nombre y teléfono. Solo administración puede editar o borrar.' },
    ],
  },
  {
    id: 'tickets-aprobar',
    titulo: 'Tickets por aprobar',
    tema: 'Operación',
    audience: 'admin',
    resumen: 'Revisa los tickets de compra y apruébalos o recházalos.',
    pasos: [
      { titulo: 'Abre Compras', texto: 'En "Compras" entra a la pestaña "Tickets por aprobar". Ahí están los tickets que capturó el equipo.' },
      { titulo: 'Revisa el ticket', texto: 'Abre el ticket y compara los renglones y el total con el documento original.' },
      { titulo: 'Aprueba o rechaza', texto: 'Si todo cuadra, toca Aprobar. Si rechazas, deja el motivo para quien lo capturó.', importante: 'Un ticket aprobado ya no se puede editar ni borrar; un admin puede anularlo.' },
      { titulo: 'Quién aprobó', texto: 'En los tickets aprobados aparece el nombre de quien lo aprobó.' },
    ],
  },
  {
    id: 'fin-periodo-prueba',
    titulo: 'Finalización de periodo de prueba',
    tema: 'Personal',
    audience: 'staff',
    resumen: 'Termina la relación de un empleado en prueba según la LFT (art. 39-A).',
    pasos: [
      { titulo: 'Abre la acción', texto: 'En Empleados, abre "Acciones" del empleado y elige "Finalización de periodo de prueba".' },
      { titulo: 'Elige el motivo', texto: 'Selecciona "No acreditó las habilidades requeridas" o "No cumple con el perfil del puesto" y agrega una nota si quieres.' },
      { titulo: 'Aviso de 30 días', texto: 'Si lleva más de 30 días, verás un aviso: la ley permite hasta 30 días de prueba (180 para directivos o técnicos). Solo avisa.' },
      { titulo: 'Confirma', texto: 'Se calcula como un finiquito, sin indemnización ni prima de antigüedad. El empleado queda inactivo, sin acceso al portal, y se genera el recibo PDF.' },
    ],
  },
  {
    id: 'vacaciones-permisos-inicio',
    titulo: 'Vacaciones y permisos en el Inicio',
    tema: 'Personal',
    audience: 'staff',
    resumen: 'Quién sale de vacaciones y qué permisos siguen vigentes.',
    pasos: [
      { titulo: 'Tarjeta Vacaciones y Permisos', texto: 'En el Inicio verás las próximas vacaciones y, debajo, "Permisos vigentes" con tipo de permiso y fecha en que termina.' },
      { titulo: 'Días restantes', texto: 'Cada permiso muestra cuántos días quedan o "Último día". Los vencidos desaparecen solos.' },
    ],
  },
];
